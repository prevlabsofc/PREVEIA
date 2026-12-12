/**
 * POST /api/chat-acoes/confirmar — executa ação pendente após Confirmar no cartão.
 */

import { sessaoComAcesso } from '@/lib/permissions/sessao'
import {
  confirmarAcaoPendenteChat,
  execucaoParaToolResult,
} from '@/lib/chat-acoes'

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

  const headerOffice = (req.headers.get('x-office-id') || '').trim() || null
  const officeId = headerOffice || contexto.acesso.officeId

  const exec = await confirmarAcaoPendenteChat({
    supabase: contexto.sessao.supabase,
    userId: contexto.sessao.user.id,
    officeId,
    token,
  })

  return Response.json({
    ok: exec.status === 'executada',
    execucao: exec,
    result: execucaoParaToolResult(exec),
  })
}
