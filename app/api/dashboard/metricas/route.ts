import {
  calcularTempoEconomizado,
  formatarDiaMes,
  inicioDoMes,
  intervaloSemanaAtual,
  metricasVazias,
  type DashboardMetricas,
} from '@/lib/dashboard-metricas'
import { carregarPermissoesUsuario, usuarioPode } from '@/lib/permissions/office-roles'
import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import { isGestaoRole } from '@/lib/escritorio'
import {
  escapePostgrestOrEq,
  montarOr,
} from '@/lib/seguranca/postgrest-escape'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function resolverOfficeIds(
  supabase: Awaited<ReturnType<typeof sessaoDaRequisicao>> extends infer S
    ? S extends { supabase: infer C }
      ? C
      : never
    : never,
  userId: string,
  officeParam: string | null,
): Promise<{ officeIds: string[]; includePersonal: boolean; viewAllClients: boolean }> {
  const { data: memberships } = await supabase
    .from('office_members')
    .select('office_id, role')
    .eq('lawyer_id', userId)

  const memList = (memberships || []) as { office_id: string; role: string | null }[]
  const directIds = memList.map((m) => m.office_id)
  const matrizIds = memList
    .filter((m) => isGestaoRole(m.role || ''))
    .map((m) => m.office_id)

  let childIds: string[] = []
  if (matrizIds.length > 0) {
    const { data: children } = await supabase
      .from('offices')
      .select('id')
      .in('parent_office_id', matrizIds)
    childIds = (children || []).map((c: { id: string }) => c.id as string)
  }

  const accessible = Array.from(new Set([...directIds, ...childIds]))

  let viewAllClients = false
  if (officeParam && officeParam !== '__all__' && accessible.includes(officeParam)) {
    const perms = await carregarPermissoesUsuario(supabase, userId, officeParam)
    viewAllClients = usuarioPode(perms, 'view_all_clients')
    return { officeIds: [officeParam], includePersonal: false, viewAllClients }
  }

  // Modo todos / sem office: usa permissões do office principal ou first
  const primary = accessible[0] || null
  if (primary) {
    const perms = await carregarPermissoesUsuario(supabase, userId, primary)
    viewAllClients = usuarioPode(perms, 'view_all_clients')
  } else {
    viewAllClients = true // solo: só vê os próprios
  }

  if (officeParam === '__all__' || !officeParam) {
    return {
      officeIds: accessible,
      includePersonal: true,
      viewAllClients,
    }
  }

  return { officeIds: accessible, includePersonal: true, viewAllClients }
}

export async function GET(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const url = new URL(req.url)
  const officeParam =
    url.searchParams.get('office_id') ||
    req.headers.get('x-office-id') ||
    null

  const { officeIds, includePersonal, viewAllClients } = await resolverOfficeIds(
    sessao.supabase,
    sessao.user.id,
    officeParam,
  )

  const uid = sessao.user.id
  const mesIni = inicioDoMes().toISOString()
  const { inicio: semIni, fim: semFim } = intervaloSemanaAtual()
  const semIniStr = semIni.toISOString().slice(0, 10)
  const semFimStr = semFim.toISOString().slice(0, 10)
  const hojeStr = new Date().toISOString().slice(0, 10)

  const out: DashboardMetricas = metricasVazias()

  // —— Documentos / petições (exclui is_exemplo) ——
  let docsQ = sessao.supabase
    .from('documents')
    .select('id, created_at, lawyer_id, office_id, is_exemplo, title')
  if (officeIds.length === 1) docsQ = docsQ.eq('office_id', officeIds[0])
  else if (officeIds.length > 1) docsQ = docsQ.in('office_id', officeIds)
  else docsQ = docsQ.eq('lawyer_id', uid)

  if (!viewAllClients && officeIds.length > 0) {
    docsQ = docsQ.eq('lawyer_id', uid)
  }

  const { data: docs } = await docsQ
  let docsRows = (docs || []) as {
    id: string
    created_at: string
    lawyer_id: string
    office_id?: string | null
    is_exemplo?: boolean | null
    title?: string | null
  }[]

  if (includePersonal && officeIds.length > 0) {
    const { data: pessoais } = await sessao.supabase
      .from('documents')
      .select('id, created_at, lawyer_id, office_id, is_exemplo, title')
      .is('office_id', null)
      .eq('lawyer_id', uid)
    const ids = new Set(docsRows.map((d) => d.id))
    for (const d of pessoais || []) {
      if (!ids.has(d.id)) docsRows.push(d as typeof docsRows[0])
    }
  }

  docsRows = docsRows.filter(
    (d) =>
      d.is_exemplo !== true &&
      !/^\[exemplo\]/i.test(String(d.title || '').trim()),
  )

  out.peticoes.total = docsRows.length
  out.peticoes.esteMes = docsRows.filter((d) => d.created_at >= mesIni).length
  out.tempoEconomizadoHoras = calcularTempoEconomizado(out.peticoes.total)

  // —— Clientes (exclui is_exemplo) ——
  let cliQ = sessao.supabase
    .from('clients')
    .select('id, created_at, lawyer_id, office_id, status, is_exemplo, name')
  if (officeIds.length === 1) cliQ = cliQ.eq('office_id', officeIds[0])
  else if (officeIds.length > 1) cliQ = cliQ.in('office_id', officeIds)
  else cliQ = cliQ.eq('lawyer_id', uid)

  if (!viewAllClients) cliQ = cliQ.eq('lawyer_id', uid)

  const { data: clients } = await cliQ
  let cliRows = (clients || []) as {
    id: string
    created_at: string
    lawyer_id: string
    office_id?: string | null
    status?: string | null
    is_exemplo?: boolean | null
    name?: string | null
  }[]

  if (includePersonal && officeIds.length > 0) {
    const { data: pessoais } = await sessao.supabase
      .from('clients')
      .select('id, created_at, lawyer_id, office_id, status, is_exemplo, name')
      .is('office_id', null)
      .eq('lawyer_id', uid)
    const ids = new Set(cliRows.map((c) => c.id))
    for (const c of pessoais || []) {
      if (!ids.has(c.id)) cliRows.push(c as typeof cliRows[0])
    }
  }

  cliRows = cliRows.filter((c) => {
    if (c.is_exemplo === true) return false
    const nome = String(c.name || '')
    if (/maria exemplo/i.test(nome) && /fictíc/i.test(nome)) return false
    return true
  })

  const ativos = cliRows.filter((c) => {
    const s = String(c.status || 'active').toLowerCase()
    return s !== 'archived' && s !== 'arquivado'
  })
  out.clientes.total = ativos.length
  out.clientes.esteMes = ativos.filter((c) => c.created_at >= mesIni).length

  // —— Tarefas abertas / atrasadas ——
  let tasksQ = sessao.supabase
    .from('tasks')
    .select('id, status, prazo, responsavel_id, criado_por, office_id')
    .neq('status', 'concluida')
  if (officeIds.length === 1) tasksQ = tasksQ.eq('office_id', officeIds[0])
  else if (officeIds.length > 1) tasksQ = tasksQ.in('office_id', officeIds)
  else {
    tasksQ = tasksQ.is('office_id', null).or(
      `criado_por.eq.${uid},responsavel_id.eq.${uid}`,
    )
  }

  const { data: tasks } = await tasksQ
  let taskRows = (tasks || []) as {
    id: string
    status: string
    prazo: string | null
    responsavel_id: string | null
    criado_por: string | null
    office_id?: string | null
  }[]

  if (includePersonal && officeIds.length > 0) {
    const { data: pessoais } = await sessao.supabase
      .from('tasks')
      .select('id, status, prazo, responsavel_id, criado_por, office_id')
      .is('office_id', null)
      .neq('status', 'concluida')
      .or(
        montarOr(
          escapePostgrestOrEq('criado_por', uid),
          escapePostgrestOrEq('responsavel_id', uid),
        ),
      )
    const ids = new Set(taskRows.map((t) => t.id))
    for (const t of pessoais || []) {
      if (!ids.has(t.id)) taskRows.push(t as typeof taskRows[0])
    }
  }

  out.tarefas.abertas = taskRows.length
  out.tarefas.atrasadas = taskRows.filter((t) => {
    if (!t.prazo) return false
    return t.prazo.slice(0, 10) < hojeStr
  }).length

  // —— Prazos esta semana ——
  let prazosQ = sessao.supabase
    .from('prazos')
    .select('id, data_prazo, concluido, office_id, lawyer_id')
    .eq('concluido', false)
    .gte('data_prazo', semIniStr)
    .lte('data_prazo', semFimStr)
    .order('data_prazo', { ascending: true })

  if (officeIds.length === 1) prazosQ = prazosQ.eq('office_id', officeIds[0])
  else if (officeIds.length > 1) prazosQ = prazosQ.in('office_id', officeIds)
  else prazosQ = prazosQ.eq('lawyer_id', uid)

  const { data: prazos } = await prazosQ
  let prazoRows = (prazos || []) as {
    id: string
    data_prazo: string
    concluido: boolean
    office_id?: string | null
  }[]

  if (includePersonal && officeIds.length > 0) {
    const { data: pessoais } = await sessao.supabase
      .from('prazos')
      .select('id, data_prazo, concluido, office_id, lawyer_id')
      .is('office_id', null)
      .eq('lawyer_id', uid)
      .eq('concluido', false)
      .gte('data_prazo', semIniStr)
      .lte('data_prazo', semFimStr)
    const ids = new Set(prazoRows.map((p) => p.id))
    for (const p of pessoais || []) {
      if (!ids.has(p.id)) prazoRows.push(p as typeof prazoRows[0])
    }
  }

  prazoRows.sort((a, b) => a.data_prazo.localeCompare(b.data_prazo))
  out.prazos.estaSemana = prazoRows.length
  out.prazos.proximo = formatarDiaMes(prazoRows[0]?.data_prazo)

  return Response.json(
    { metricas: out, officeIds, viewAllClients },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
