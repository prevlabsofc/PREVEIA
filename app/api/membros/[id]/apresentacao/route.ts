import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import { carregarPermissoesUsuario } from '@/lib/permissions/office-roles'
import { capsDoViewer, carregarMembroPerfil } from '@/lib/membro-perfil'
import { TIPO_TAREFA_ROTULO, isTaskTipo, type TaskTipo } from '@/lib/tasks'
import { GRUPOS_AGENTES } from '@/lib/agentes/catalogo'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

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

  // Nunca enviar dados sensíveis nesta rota (sem selfie/KYC, e-mail, WhatsApp)
  const perfilPublico = {
    lawyer_id: perfil.lawyer_id,
    name: perfil.name,
    display_name: perfil.display_name,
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

  const [{ data: docs }, { data: tasks }, { data: clients }] = await Promise.all([
    sessao.supabase
      .from('documents')
      .select('id, created_at, agent_type, type')
      .eq('lawyer_id', targetId)
      .gte('created_at', deIso)
      .lte('created_at', ateIso),
    sessao.supabase
      .from('tasks')
      .select('id, status, prazo, concluida_em, created_at, tipo_tarefa, tipo_peticao, titulo')
      .eq('office_id', perms.officeId)
      .eq('responsavel_id', targetId)
      .gte('created_at', deIso)
      .lte('created_at', ateIso),
    sessao.supabase
      .from('clients')
      .select('id')
      .or(`assigned_lawyer_id.eq.${targetId},lawyer_id.eq.${targetId}`)
      .gte('created_at', deIso)
      .lte('created_at', ateIso),
  ])

  const isContratoOuProcuracao = (agentType: string | null | undefined) => {
    const t = String(agentType || '').toLowerCase()
    return (
      t.includes('contrato') ||
      t.includes('honorario') ||
      t.startsWith('procuracao') ||
      t === 'procuracao'
    )
  }
  const contracts = (docs || []).filter((d) => isContratoOuProcuracao(d.agent_type))
  const peticoesDocs = (docs || []).filter((d) => !isContratoOuProcuracao(d.agent_type))

  // Também tarefas onde é assignee
  let tasksExtra: typeof tasks = []
  const { data: asg } = await sessao.supabase
    .from('task_assignees')
    .select('task_id')
    .eq('lawyer_id', targetId)
  const asgIds = (asg || []).map((a: { task_id: string }) => a.task_id)
  if (asgIds.length) {
    const { data: more } = await sessao.supabase
      .from('tasks')
      .select('id, status, prazo, concluida_em, created_at, tipo_tarefa, tipo_peticao, titulo')
      .eq('office_id', perms.officeId)
      .in('id', asgIds)
      .gte('created_at', deIso)
      .lte('created_at', ateIso)
    tasksExtra = more || []
  }

  const taskMap = new Map<string, (typeof tasks extends (infer U)[] | null ? U : never)>()
  for (const t of [...(tasks || []), ...tasksExtra]) {
    if (t?.id) taskMap.set(t.id, t)
  }
  const allTasks = Array.from(taskMap.values())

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

  // Produção por semana
  const producaoSemana: { label: string; peticoes: number; tarefas: number }[] = []
  const cursor = new Date(de)
  while (cursor <= ate) {
    const weekStart = new Date(cursor)
    const weekEnd = new Date(cursor)
    weekEnd.setDate(weekEnd.getDate() + 6)
    weekEnd.setHours(23, 59, 59, 999)
    const labelW = weekStart.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
    const peticoes = peticoesDocs.filter((d) => {
      const c = new Date(d.created_at)
      return c >= weekStart && c <= weekEnd
    }).length
    const tarefas = allTasks.filter((t) => {
      const c = new Date(t.created_at)
      return c >= weekStart && c <= weekEnd
    }).length
    producaoSemana.push({ label: labelW, peticoes, tarefas })
    cursor.setDate(cursor.getDate() + 7)
  }

  // Petições por tipo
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

  // Timeline (sem nomes de clientes)
  type Ativ = { em: string; texto: string }
  const atividades: Ativ[] = []
  for (const d of peticoesDocs) {
    const tipo = AGENTE_NOME.get(String(d.agent_type || '')) || String(d.agent_type || d.type || 'petição')
    atividades.push({
      em: d.created_at,
      texto: `Gerou petição de ${tipo}`,
    })
  }
  for (const t of concluidas) {
    const tipo = isTaskTipo(t.tipo_tarefa)
      ? TIPO_TAREFA_ROTULO[t.tipo_tarefa as TaskTipo]
      : 'tarefa'
    atividades.push({
      em: t.concluida_em || t.created_at,
      texto: `Concluiu tarefa ${tipo}`,
    })
  }
  for (const c of contracts) {
    atividades.push({
      em: c.created_at,
      texto: 'Gerou contrato/procuração',
    })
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
      clientesAtendidos: (clients || []).length,
    },
    graficos: {
      producaoSemana,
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
