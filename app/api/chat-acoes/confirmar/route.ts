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
  try {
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

    const { trackServerEvent } = await import('@/lib/analytics/server')
    trackServerEvent(contexto.sessao.user.id, 'chat_acao', {
      nome: 'acao' in exec ? exec.acao : 'desconhecida',
      resultado: exec.status === 'executada' ? 'confirmada' : 'bloqueada',
    })

    return Response.json({
      ok: exec.status === 'executada',
      execucao: exec,
      result: execucaoParaToolResult(exec),
    })
  } catch (e) {
    const { captureException } = await import('@/lib/monitoring/sentry')
    captureException(e, { tags: { rota: 'chat_acoes_confirmar' } })
    return Response.json({ error: 'erro_interno' }, { status: 500 })
  }
}
