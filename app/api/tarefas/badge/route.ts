import { sessaoDaRequisicao } from '@/lib/permissions/sessao'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** GET /api/tarefas/badge — tarefas atribuídas não concluídas (1 request, sem N+1 no client). */
export async function GET(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const { data: asgn } = await sessao.supabase
    .from('task_assignees')
    .select('task_id')
    .eq('lawyer_id', sessao.user.id)
    .limit(500)

  const taskIds = Array.from(
    new Set((asgn || []).map((a) => a.task_id as string).filter(Boolean)),
  )
  if (taskIds.length === 0) {
    return Response.json({ abertas: 0 })
  }

  const { count, error } = await sessao.supabase
    .from('tasks')
    .select('id', { count: 'exact', head: true })
    .in('id', taskIds)
    .neq('status', 'concluida')

  if (error) {
    console.error('[tarefas/badge]', error.message)
    return Response.json({ abertas: 0 })
  }

  return Response.json({ abertas: typeof count === 'number' ? count : 0 })
}