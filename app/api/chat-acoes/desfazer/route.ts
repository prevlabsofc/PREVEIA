/**
 * POST /api/chat-acoes/desfazer — desfaz ação reversível (token, 10 min).
 */

import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { desfazerAcaoChat } from '@/lib/chat-acoes'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  const body = (await req.json().catch(() => ({}))) as { undoToken?: string }
  const undoToken = String(body.undoToken || '').trim()
  if (!undoToken) {
    return Response.json({ error: 'undoToken obrigatório' }, { status: 400 })
  }

  const headerOffice = (req.headers.get('x-office-id') || '').trim() || null
  const officeId = headerOffice || contexto.acesso.officeId

  const resultado = await desfazerAcaoChat({
    supabase: contexto.sessao.supabase,
    userId: contexto.sessao.user.id,
    officeId,
    undoToken,
  })

  if (!resultado.ok) {
    return Response.json(
      { ok: false, error: resultado.mensagem, codigo: resultado.codigo },
      { status: 400 },
    )
  }

  return Response.json({
    ok: true,
    mensagem: resultado.mensagem,
    href: resultado.href ?? null,
  })
}
