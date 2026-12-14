/**
 * GET /api/ia-conversas — lista leve (id, título, updated_at…), paginada.
 * Sem coluna messages.
 */

import { sessaoComAcesso } from '@/lib/permissions/sessao'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const LIST_SELECT =
  'id, title, updated_at, pasta, client_id, title_locked, pinned, pinned_at, conversation_type, document_generated, lawyer_id'

export async function GET(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) {
    return Response.json({ error: 'Não autenticado' }, { status: 401 })
  }
  const { sessao } = contexto
  const { supabase, user } = sessao

  const url = new URL(req.url)
  const limit = Math.max(1, Math.min(Number(url.searchParams.get('limit') || 40), 100))
  const offset = Math.max(0, Number(url.searchParams.get('offset') || 0) || 0)

  // RLS cobre dono + compartilhados; não filtrar lawyer_id aqui.
  const { data, error } = await supabase
    .from('ia_conversations')
    .select(LIST_SELECT)
    .order('pinned', { ascending: false, nullsFirst: false })
    .order('updated_at', { ascending: false })
    .range(offset, offset + limit - 1)

  if (error) {
    console.error('[ia-conversas] list:', error.message)
    return Response.json({ error: 'Falha ao listar conversas' }, { status: 500 })
  }

  const items = (data || []).map((row) => {
    const lawyerId = typeof row.lawyer_id === 'string' ? row.lawyer_id : null
    return {
      id: row.id as string,
      title: (row.title as string) || 'Nova conversa',
      updated_at: row.updated_at as string,
      pasta: (row.pasta as string | null) ?? null,
      client_id: (row.client_id as string | null) ?? null,
      title_locked: Boolean(row.title_locked),
      pinned: Boolean(row.pinned),
      pinned_at: (row.pinned_at as string | null) ?? null,
      conversation_type: (row.conversation_type as string | null) ?? null,
      document_generated: Boolean(row.document_generated),
      lawyer_id: lawyerId,
      sou_dono: lawyerId === user.id,
    }
  })

  return Response.json({
    items,
    nextOffset: items.length < limit ? null : offset + items.length,
  })
}
