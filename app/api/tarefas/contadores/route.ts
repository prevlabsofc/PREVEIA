import { carregarPermissoesUsuario, usuarioPode } from '@/lib/permissions/office-roles'
import { sessaoDaRequisicao } from '@/lib/permissions/sessao'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * GET /api/tarefas/contadores?periodo_dias=30
 * Retorna por membro: tarefas concluídas + petições geradas no período.
 * Responsáveis vêm de task_assignees (não de assignee_id / coluna inexistente).
 */
export async function GET(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const perms = await carregarPermissoesUsuario(sessao.supabase, sessao.user.id)
  if (!perms.officeId) {
    return Response.json({ contadores: [], periodoDias: 30 })
  }

  const url = new URL(req.url)
  const periodoDias = Math.min(
    365,
    Math.max(1, Number(url.searchParams.get('periodo_dias') || 30) || 30)
  )
  const desde = new Date()
  desde.setDate(desde.getDate() - periodoDias)
  const desdeIso = desde.toISOString()

  const { data: membros } = await sessao.supabase
    .from('lawyers')
    .select('id, name')
    .eq('office_id', perms.officeId)

  const lista = (membros || []) as { id: string; name: string | null }[]
  const ids = lista.map((m) => m.id)
  if (ids.length === 0) {
    return Response.json({ contadores: [], periodoDias })
  }

  const podeVerTodas = usuarioPode(perms, 'view_all_tasks')
  const idsEscopo = podeVerTodas ? ids : [sessao.user.id]

  const [{ data: tasksConcluidas }, { data: docs }] = await Promise.all([
    sessao.supabase
      .from('tasks')
      .select('id, concluida_em, status')
      .eq('office_id', perms.officeId)
      .eq('status', 'concluida')
      .gte('concluida_em', desdeIso),
    sessao.supabase
      .from('documents')
      .select('lawyer_id, created_at')
      .in('lawyer_id', idsEscopo)
      .gte('created_at', desdeIso),
  ])

  const taskIds = (tasksConcluidas || []).map((t) => t.id as string).filter(Boolean)
  const assigneesByLawyer = new Map<string, number>()
  for (const id of idsEscopo) assigneesByLawyer.set(id, 0)

  if (taskIds.length > 0) {
    const { data: asgn } = await sessao.supabase
      .from('task_assignees')
      .select('task_id, lawyer_id')
      .in('task_id', taskIds)
      .in('lawyer_id', idsEscopo)

    for (const a of asgn || []) {
      const lid = a.lawyer_id as string
      if (assigneesByLawyer.has(lid)) {
        assigneesByLawyer.set(lid, (assigneesByLawyer.get(lid) || 0) + 1)
      }
    }
  }

  const map = new Map<string, { tarefasConcluidas: number; peticoes: number }>()
  for (const id of idsEscopo) {
    map.set(id, {
      tarefasConcluidas: assigneesByLawyer.get(id) || 0,
      peticoes: 0,
    })
  }
  for (const d of docs || []) {
    const s = map.get(d.lawyer_id as string)
    if (s) s.peticoes += 1
  }

  const contadores = lista
    .filter((m) => idsEscopo.includes(m.id))
    .map((m) => ({
      id: m.id,
      nome: m.name?.trim() || 'Sem nome',
      tarefasConcluidas: map.get(m.id)?.tarefasConcluidas || 0,
      peticoes: map.get(m.id)?.peticoes || 0,
    }))
    .sort((a, b) => b.tarefasConcluidas + b.peticoes - (a.tarefasConcluidas + a.peticoes))

  return Response.json({ contadores, periodoDias })
}
