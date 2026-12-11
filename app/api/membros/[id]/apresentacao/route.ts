import { createClient } from '@supabase/supabase-js'
import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import { carregarPermissoesUsuario } from '@/lib/permissions/office-roles'
import { capsDoViewer, carregarMembroPerfil } from '@/lib/membro-perfil'
import { TIPO_TAREFA_ROTULO, isTaskTipo, type TaskTipo } from '@/lib/tasks'
import { GRUPOS_AGENTES } from '@/lib/agentes/catalogo'
import { nomeExibicao } from '@/lib/nome-exibicao'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Admin client bypasses RLS so the CEO can view stats of any team member
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
)

const AGENTE_NOME = new Map(
  GRUPOS_AGENTES.flatMap((g) => g.agentes.map((a) => [a.key, a.nome] as const))
)

function parsePeriodo(url: URL): { de: Date; ate: Date; label: string } {
  const agora = new Date()
  const ate = new Date(agora)
  ate.setHours(23, 59, 59, 999)
  const periodo = url.searchParams.get('periodo') || 'mes'
  const deCustom = url.searchParams.get('de')
  const ateCustom = url.searchParams.get('ate')

  if (periodo === 'personalizado' && deCustom && ateCustom) {
    const de = new Date(deCustom.slice(0, 10) + 'T00:00:00')
    const ateP = new Date(ateCustom.slice(0, 10) + 'T23:59:59')
    return { de, ate: ateP, label: 'Personalizado' }
  }

  const de = new Date(agora)
  de.setHours(0, 0, 0, 0)
  if (periodo === 'semana') {
    de.setDate(de.getDate() - 6)
    return { de, ate, label: 'Semana' }
  }
  if (periodo === 'trimestre') {
    de.setMonth(de.getMonth() - 3)
    return { de, ate, label: 'Trimestre' }
  }
  if (periodo === 'ano') {
    de.setFullYear(de.getFullYear() - 1)
    return { de, ate, label: 'Ano' }
  }
  // mês
  de.setDate(1)
  return { de, ate, label: 'Mês' }
}

export async function GET(req: Request, ctx: RouteContext<'/api/membros/[id]/apresentacao'>) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const { id: targetId } = await ctx.params
  if (!targetId) return Response.json({ error: 'id_obrigatorio' }, { status: 400 })

  const perms = await carregarPermissoesUsuario(sessao.supabase, sessao.user.id)
  if (!perms.officeId) {
    return Response.json({ error: 'sem_escritorio' }, { status: 403 })
  }

  const caps = capsDoViewer({
    viewerId: sessao.user.id,
    targetId,
    viewerIsDono: perms.isDono,
    viewerRole: perms.role?.is_system ? 'dono' : null,
    viewerRoleNome: perms.role?.nome || null,
  })

  if (!caps.podeApresentar) {
    return Response.json({ error: 'sem_permissao' }, { status: 403 })
  }

  // Target must be same office
  const { data: mem } = await sessao.supabase
    .from('office_members')
    .select('lawyer_id')
    .eq('office_id', perms.officeId)
    .eq('lawyer_id', targetId)
    .maybeSingle()
  if (!mem) {
    const { data: law } = await sessao.supabase
      .from('lawyers')
      .select('id')
      .eq('id', targetId)
      .eq('office_id', perms.officeId)
      .maybeSingle()
    if (!law) return Response.json({ error: 'membro_nao_encontrado' }, { status: 404 })
  }

  const perfil = await carregarMembroPerfil(sessao.supabase, targetId, perms.officeId)
  if (!perfil) return Response.json({ error: 'membro_nao_encontrado' }, { status: 404 })

  // Compute display name server-side — never expose or use the office name as the person's name
  const nomeComputado = nomeExibicao({
    display_name: perfil.display_name,
    name: perfil.name,
    email: perfil.email,       // available from carregarMembroPerfil; used as fallback when name=office_name
    office_name: perfil.office_nome,
  })

  // Dados públicos do perfil (sem e-mail, selfie, WhatsApp)
  const perfilPublico = {
    lawyer_id: perfil.lawyer_id,
    name: perfil.name,
    display_name: perfil.display_name,
    nome_computado: nomeComputado,   // resolved name, never shows office name
    logo_url: perfil.logo_url,
    oab_number: perfil.oab_number,
    oab_uf: perfil.oab_uf,
    oabs: perfil.oabs,
    role_nome: perfil.role_nome,
    role_cor: perfil.role_cor,
    joined_at: perfil.joined_at,
    office_nome: perfil.office_nome,
    team_name: perfil.team_name,
  }

  const url = new URL(req.url)
  const { de, ate, label } = parsePeriodo(url)
  const deIso = de.toISOString()
  const ateIso = ate.toISOString()

  // Use admin client for all data queries: RLS on documents restricts cross-member access,
  // so a CEO viewing a member's stats would see 0 with the user client.
  const [{ data: docs }, { data: tasks }, { data: taskAsgn }] = await Promise.all([
    supabaseAdmin
      .from('documents')
      .select('id, created_at, agent_type, type, client_id')
      .eq('lawyer_id', targetId)
      .gte('created_at', deIso)
      .lte('created_at', ateIso),
    supabaseAdmin
      .from('tasks')
      .select('id, status, prazo, concluida_em, iniciada_em, created_at, tipo_tarefa, tipo_peticao, titulo')
      .eq('office_id', perms.officeId)
      .eq('responsavel_id', targetId)
      .gte('created_at', deIso)
      .lte('created_at', ateIso),
    supabaseAdmin
      .from('task_assignees')
      .select('task_id')
      .eq('lawyer_id', targetId),
  ])

  // Also get tasks where the lawyer is an assignee (not responsavel)
  const asgIds = (taskAsgn || []).map((a: { task_id: string }) => a.task_id)
  let tasksExtra: typeof tasks = []
  if (asgIds.length) {
    const { data: more } = await supabaseAdmin
      .from('tasks')
      .select('id, status, prazo, concluida_em, iniciada_em, created_at, tipo_tarefa, tipo_peticao, titulo')
      .eq('office_id', perms.officeId)
      .in('id', asgIds)
      .gte('created_at', deIso)
      .lte('created_at', ateIso)
    tasksExtra = more || []
  }

  // Merge tasks deduplicating by id
  const taskMap = new Map<string, NonNullable<typeof tasks>[number]>()
  for (const t of [...(tasks || []), ...tasksExtra]) {
    if (t?.id) taskMap.set(t.id, t as NonNullable<typeof tasks>[number])
  }
  const allTasks = Array.from(taskMap.values())

  // Classify documents: check both agent_type AND type columns for contracts/procuração
  const isContratoOuProcuracao = (agentType: string | null | undefined, tipo: string | null | undefined) => {
    const t = String(agentType || tipo || '').toLowerCase()
    return (
      t.includes('contrato') ||
      t.includes('honorario') ||
      t.startsWith('procuracao') ||
      t === 'procuracao'
    )
  }
  const contracts = (docs || []).filter((d) => isContratoOuProcuracao(d.agent_type, d.type))
  const peticoesDocs = (docs || []).filter((d) => !isContratoOuProcuracao(d.agent_type, d.type))

  // Clientes atendidos = distinct client_ids found in documents generated by this lawyer in the period
  const clientesAtendidos = new Set(
    (docs || []).filter((d) => d.client_id).map((d) => d.client_id as string)
  ).size

  const concluidas = allTasks.filter((t) => t.status === 'concluida')
  const abertas = allTasks.filter((t) => t.status !== 'concluida')
  const agora = new Date()
  const atrasadas = abertas.filter((t) => {
    if (!t.prazo) return false
    return new Date(String(t.prazo).slice(0, 10) + 'T23:59:59') < agora
  })

  const noPrazo = concluidas.filter((t) => {
    if (!t.prazo || !t.concluida_em) return true
    return new Date(t.concluida_em) <= new Date(String(t.prazo).slice(0, 10) + 'T23:59:59')
  })
  const taxaNoPrazo =
    concluidas.length === 0 ? null : Math.round((noPrazo.length / concluidas.length) * 100)

  // Tempo médio de conclusão (iniciada_em → concluida_em; fallback created_at)
  const duracoesMs = concluidas
    .map((t) => {
      const fim = t.concluida_em ? new Date(t.concluida_em).getTime() : NaN
      const iniRaw =
        (t as { iniciada_em?: string | null }).iniciada_em || t.created_at
      const ini = iniRaw ? new Date(iniRaw).getTime() : NaN
      if (Number.isNaN(fim) || Number.isNaN(ini) || fim < ini) return null
      return fim - ini
    })
    .filter((x): x is number => x != null)
  const tempoMedioMs =
    duracoesMs.length === 0
      ? null
      : Math.round(duracoesMs.reduce((a, b) => a + b, 0) / duracoesMs.length)
  let tempoMedioConclusao: string | null = null
  if (tempoMedioMs != null) {
    const mins = Math.round(tempoMedioMs / 60000)
    if (mins < 60) tempoMedioConclusao = `${Math.max(1, mins)}min`
    else {
      const h = Math.floor(mins / 60)
      const m = mins % 60
      tempoMedioConclusao = m > 0 ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`
    }
  }

  // Build production time-series: day granularity for ≤31 days, weekly otherwise
  const diffDays = Math.ceil((ate.getTime() - de.getTime()) / (1000 * 60 * 60 * 24))
  const useDays = diffDays <= 31
  const producaoPorPeriodo: { label: string; peticoes: number; tarefas: number }[] = []

  if (useDays) {
    const cursor = new Date(de)
    while (cursor <= ate) {
      const dayStart = new Date(cursor)
      dayStart.setHours(0, 0, 0, 0)
      const dayEnd = new Date(cursor)
      dayEnd.setHours(23, 59, 59, 999)
      const labelD = dayStart.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
      const p = peticoesDocs.filter((d) => {
        const c = new Date(d.created_at)
        return c >= dayStart && c <= dayEnd
      }).length
      const ta = allTasks.filter((t) => {
        const c = new Date(t.created_at)
        return c >= dayStart && c <= dayEnd
      }).length
      producaoPorPeriodo.push({ label: labelD, peticoes: p, tarefas: ta })
      cursor.setDate(cursor.getDate() + 1)
    }
  } else {
    const cursor = new Date(de)
    while (cursor <= ate) {
      const weekStart = new Date(cursor)
      const weekEnd = new Date(cursor)
      weekEnd.setDate(weekEnd.getDate() + 6)
      weekEnd.setHours(23, 59, 59, 999)
      const labelW = weekStart.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
      const p = peticoesDocs.filter((d) => {
        const c = new Date(d.created_at)
        return c >= weekStart && c <= weekEnd
      }).length
      const ta = allTasks.filter((t) => {
        const c = new Date(t.created_at)
        return c >= weekStart && c <= weekEnd
      }).length
      producaoPorPeriodo.push({ label: labelW, peticoes: p, tarefas: ta })
      cursor.setDate(cursor.getDate() + 7)
    }
  }

  // Petições por tipo de benefício
  const peticoesPorTipoMap = new Map<string, number>()
  for (const d of peticoesDocs) {
    const key = String(d.agent_type || d.type || 'outro')
    const nome = AGENTE_NOME.get(key) || key
    peticoesPorTipoMap.set(nome, (peticoesPorTipoMap.get(nome) || 0) + 1)
  }
  const peticoesPorTipo = Array.from(peticoesPorTipoMap.entries())
    .map(([nome, qtd]) => ({ nome, qtd }))
    .sort((a, b) => b.qtd - a.qtd)

  // Tarefas por tipo
  const tarefasPorTipoMap = new Map<string, number>()
  for (const t of allTasks) {
    const tipo = isTaskTipo(t.tipo_tarefa) ? (t.tipo_tarefa as TaskTipo) : 'outro'
    const nome = TIPO_TAREFA_ROTULO[tipo]
    tarefasPorTipoMap.set(nome, (tarefasPorTipoMap.get(nome) || 0) + 1)
  }
  const tarefasPorTipo = Array.from(tarefasPorTipoMap.entries())
    .map(([nome, qtd]) => ({ nome, qtd }))
    .sort((a, b) => b.qtd - a.qtd)

  // Timeline — no client names, with activity type for icon rendering on the client
  type Ativ = { em: string; texto: string; tipo: string }
  const atividades: Ativ[] = []
  for (const d of peticoesDocs) {
    const tipo = AGENTE_NOME.get(String(d.agent_type || '')) || String(d.agent_type || d.type || 'petição')
    atividades.push({ em: d.created_at, texto: `Gerou petição de ${tipo}`, tipo: 'peticao' })
  }
  for (const t of concluidas) {
    const tipo = isTaskTipo(t.tipo_tarefa)
      ? TIPO_TAREFA_ROTULO[t.tipo_tarefa as TaskTipo]
      : 'tarefa'
    atividades.push({ em: t.concluida_em || t.created_at, texto: `Concluiu ${tipo}`, tipo: 'tarefa' })
  }
  for (const c of contracts) {
    atividades.push({ em: c.created_at, texto: 'Gerou contrato/procuração', tipo: 'contrato' })
  }
  atividades.sort((a, b) => new Date(b.em).getTime() - new Date(a.em).getTime())

  // Branding do escritório (público)
  const { data: office } = await sessao.supabase
    .from('offices')
    .select('id, nome, logo_url, parent_office_id')
    .eq('id', perms.officeId)
    .maybeSingle()

  let logoUrl = (office?.logo_url as string) || null
  if (!logoUrl && office?.parent_office_id) {
    const { data: matriz } = await sessao.supabase
      .from('offices')
      .select('logo_url')
      .eq('id', office.parent_office_id)
      .maybeSingle()
    logoUrl = (matriz?.logo_url as string) || null
  }

  return Response.json({
    perfil: perfilPublico,
    periodo: { de: deIso, ate: ateIso, label },
    indicadores: {
      peticoesGeradas: peticoesDocs.length,
      contratos: contracts.length,
      tarefasConcluidas: concluidas.length,
      tarefasAbertas: abertas.length,
      tarefasAtrasadas: atrasadas.length,
      taxaConclusaoNoPrazo: taxaNoPrazo,
      tempoMedioConclusao,
      tempoMedioConclusaoMs: tempoMedioMs,
      clientesAtendidos,
    },
    graficos: {
      producaoPorPeriodo,
      producaoSemana: producaoPorPeriodo, // backwards compat alias
      peticoesPorTipo,
      tarefasPorTipo,
    },
    atividades: atividades.slice(0, 40),
    escritorio: {
      nome: office?.nome || perfil.office_nome,
      logo_url: logoUrl,
    },
  })
}
