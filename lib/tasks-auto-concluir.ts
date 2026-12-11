/**
 * Auto-conclusão de tarefas ao gerar petição vinculada a cliente + tipo.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { marcarItemGerarPeticao, parseChecklist } from '@/lib/tasks'

type Db = SupabaseClient

/**
 * Marca como concluídas as tarefas do responsável ligadas ao cliente e ao
 * tipo de petição gerada; checa o item de checklist "Gerar petição" e grava
 * o document_id. Preferência: RPC; fallback: update direto (migration antiga).
 */
export async function autoConcluirTarefasPorPeticao(opts: {
  db: Db
  officeId: string | null | undefined
  lawyerId: string
  clientId: string | null | undefined
  tipoPeticao: string | null | undefined
  documentId: string | null | undefined
}): Promise<number> {
  const { db, officeId, lawyerId, clientId, tipoPeticao, documentId } = opts
  if (!officeId || !clientId || !tipoPeticao || !documentId) return 0

  const { data: rpcCount, error: rpcErr } = await db.rpc('concluir_tarefas_por_peticao', {
    p_office_id: officeId,
    p_lawyer_id: lawyerId,
    p_cliente_id: clientId,
    p_tipo_peticao: tipoPeticao,
    p_document_id: documentId,
  })

  if (!rpcErr && typeof rpcCount === 'number') return rpcCount
  if (rpcErr) {
    console.warn('[tasks] RPC concluir_tarefas_por_peticao:', rpcErr.message)
  }

  // Fallback sem RPC (migration ainda não aplicada ou função ausente)
  const { data: rows, error } = await db
    .from('tasks')
    .select('id, checklist, document_id, tipo_tarefa, responsavel_id')
    .eq('office_id', officeId)
    .eq('cliente_id', clientId)
    .eq('tipo_peticao', tipoPeticao)
    .neq('status', 'concluida')

  if (error || !rows?.length) return 0

  const taskIds = rows.map((r) => r.id as string)
  const { data: asg } = await db
    .from('task_assignees')
    .select('task_id, lawyer_id')
    .in('task_id', taskIds)
    .eq('lawyer_id', lawyerId)
  const assigneeSet = new Set((asg || []).map((a: { task_id: string }) => a.task_id))

  let n = 0
  for (const row of rows) {
    const tipo = String((row as { tipo_tarefa?: string }).tipo_tarefa || 'peticao')
    if (tipo !== 'peticao') continue
    const isResp =
      row.responsavel_id === lawyerId || assigneeSet.has(row.id as string)
    if (!isResp) continue

    const checklist = marcarItemGerarPeticao(parseChecklist(row.checklist))
    const { error: upErr } = await db
      .from('tasks')
      .update({
        status: 'concluida',
        concluida_em: new Date().toISOString(),
        document_id: row.document_id || documentId,
        checklist,
      })
      .eq('id', row.id)
    if (!upErr) n += 1
  }
  return n
}
