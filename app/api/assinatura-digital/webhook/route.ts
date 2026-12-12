/**
 * Stub de webhook — ZapSign/ClickSign.
 * NÃO processa eventos reais até o provedor ser aprovado e as chaves configuradas.
 */

import { processarWebhookStub } from '@/lib/assinatura-digital'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const provedorHeader = (req.headers.get('x-assinatura-provedor') || '').toLowerCase()
  const provedor =
    provedorHeader === 'clicksign' ? 'clicksign' : 'zapsign'

  let payload: unknown = null
  try {
    payload = await req.json()
  } catch {
    payload = null
  }

  const r = await processarWebhookStub({ provedor, payload })
  return Response.json({
    ok: false,
    status: r.status,
    message: r.mensagem,
    note: 'Integração de assinatura digital ainda não ativada (Prompt Z5 — aguarda aprovação).',
  })
}
