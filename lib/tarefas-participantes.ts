/**
 * Sincroniza responsáveis e observadores de uma tarefa.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

type Db = SupabaseClient

export async function carregarParticipantes(
  db: Db,
  taskIds: string[]
): Promise<{
  assignees: Map<string, string[]>
  watchers: Map<string, string[]>
}> {
  const assignees = new Map<string, string[]>()
  const watchers = new Map<string, string[]>()
  if (!taskIds.length) return { assignees, watchers }

  const [{ data: aRows }, { data: wRows }] = await Promise.all([
    db.from('task_assignees').select('task_id, lawyer_id').in('task_id', taskIds),
    db.from('task_watchers').select('task_id, lawyer_id').in('task_id', taskIds),
  ])

  for (const r of aRows || []) {
    const tid = String((r as { task_id: string }).task_id)
    const lid = String((r as { lawyer_id: string }).lawyer_id)
    const list = assignees.get(tid) || []
    list.push(lid)
    assignees.set(tid, list)
  }
  for (const r of wRows || []) {
    const tid = String((r as { task_id: string }).task_id)
    const lid = String((r as { lawyer_id: string }).lawyer_id)
    const list = watchers.get(tid) || []
    list.push(lid)
    watchers.set(tid, list)
  }
  return { assignees, watchers }
}

export async function sincronizarAssignees(
  db: Db,
  taskId: string,
  lawyerIds: string[]
): Promise<{ ok: boolean; error?: string }> {
  const unique = [...new Set(lawyerIds.filter(Boolean))]
  if (!unique.length) return { ok: false, error: 'sem_responsavel' }

  const { error: delErr } = await db.from('task_assignees').delete().eq('task_id', taskId)
  if (delErr && !delErr.message?.includes('does not exist')) {
    return { ok: false, error: delErr.message }
  }

  if (unique.length) {
    const { error: insErr } = await db.from('task_assignees').insert(
      unique.map((lawyer_id) => ({ task_id: taskId, lawyer_id }))
    )
    if (insErr && !insErr.message?.includes('does not exist')) {
      return { ok: false, error: insErr.message }
    }
  }
  return { ok: true }
}

export async function sincronizarWatchers(
  db: Db,
  taskId: string,
  lawyerIds: string[]
): Promise<{ ok: boolean; error?: string }> {
  const unique = [...new Set(lawyerIds.filter(Boolean))]

  const { error: delErr } = await db.from('task_watchers').delete().eq('task_id', taskId)
  if (delErr && !delErr.message?.includes('does not exist')) {
    return { ok: false, error: delErr.message }
  }

  if (unique.length) {
    const { error: insErr } = await db.from('task_watchers').insert(
      unique.map((lawyer_id) => ({ task_id: taskId, lawyer_id }))
    )
    if (insErr && !insErr.message?.includes('does not exist')) {
      return { ok: false, error: insErr.message }
    }
  }
  return { ok: true }
}

export async function notificarParticipantes(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: any,
  opts: {
    lawyerIds: string[]
    excluirId?: string | null
    titulo: string
    taskId: string
    prefixo?: string
    tipo?: string
    atorId?: string | null
    officeId?: string | null
    corpo?: string | null
  }
) {
  const { criarNotificacoes } = await import('@/lib/notifications')
  const prefixo = opts.prefixo || 'Nova tarefa'
  const tipo = opts.tipo || 'task_assigned'
  await criarNotificacoes(db, {
    userIds: opts.lawyerIds,
    excluirId: opts.excluirId,
    titulo: `${prefixo}: ${opts.titulo}`,
    corpo: opts.corpo ?? opts.titulo,
    tipo,
    categoria: 'tarefas',
    link: `/tarefas?task=${opts.taskId}`,
    refId: opts.taskId,
    atorId: opts.atorId,
    officeId: opts.officeId,
    status: 'done',
    progress: 100,
  })
}
