/**
 * GET /api/ia-conversas — lista leve (id, título, updated_at…), paginada.
 * Sem coluna messages.
 */

import { sessaoComAcesso } from '@/lib/permissions/sessao'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Preferido → fallback se colunas extras ainda não existirem no projeto. */
const LIST_SELECTS = [
  {
    select:
      'id, title, updated_at, pasta, client_id, title_locked, pinned, pinned_at, conversation_type, document_generated, lawyer_id',
    orderPinned: true,
  },
  {
    select: 'id, title, updated_at, pasta, client_id, lawyer_id',
    orderPinned: false,
  },
  {
    select: 'id, title, updated_at, lawyer_id',
    orderPinned: false,
  },
] as const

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
  let data: unknown[] | null = null
  let lastError: string | null = null

  for (const opts of LIST_SELECTS) {
    let query = supabase
      .from('ia_conversations')
      .select(opts.select)
      .range(offset, offset + limit - 1)
    if (opts.orderPinned) {
      query = query
        .order('pinned', { ascending: false, nullsFirst: false })
        .order('updated_at', { ascending: false })
    } else {
      query = query.order('updated_at', { ascending: false })
    }
    const res = await query
    if (!res.error) {
      data = res.data as unknown[] | null
      lastError = null
      break
    }
    lastError = res.error.message
  }

  if (lastError) {
    console.error('[ia-conversas] list:', lastError)
    return Response.json({ error: 'Falha ao listar conversas' }, { status: 500 })
  }

  const items = (data || []).map((raw) => {
    const row = raw as Record<string, unknown>
    const lawyerId = typeof row.lawyer_id === 'string' ? row.lawyer_id : null
    return {
      id: row.id as string,
      title: (row.title as string) || 'Nova conversa',
      updated_at: row.updated_at as string,
      pasta: typeof row.pasta === 'string' ? row.pasta : null,
      client_id: typeof row.client_id === 'string' ? row.client_id : null,
      title_locked: Boolean(row.title_locked),
      pinned: Boolean(row.pinned),
      pinned_at: typeof row.pinned_at === 'string' ? row.pinned_at : null,
      conversation_type:
        typeof row.conversation_type === 'string' ? row.conversation_type : null,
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
