/**
 * POST /api/chat-acoes/cancelar — cancela ação pendente.
 */

import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { cancelarAcaoPendente } from '@/lib/chat-acoes'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  const body = (await req.json().catch(() => ({}))) as { token?: string }
  const token = String(body.token || '').trim()
  if (!token) {
    return Response.json({ error: 'token obrigatório' }, { status: 400 })
  }

  const r = await cancelarAcaoPendente(
    contexto.sessao.supabase,
    token,
    contexto.sessao.user.id,
  )

  if (!r.ok) {
    return Response.json({ ok: false, error: r.mensagem }, { status: 400 })
  }
  return Response.json({ ok: true })
}
