/**
 * Idempotência de webhooks via tabela webhook_eventos (SEC-2).
 */

import { tryCreateAdminClient } from '@/lib/supabase/admin'
import type { Json } from '@/lib/supabase/database.types'
import { registrarSegurancaEvento } from '@/lib/seguranca/eventos'
import { checarRateLimit, RATE_WEBHOOK } from '@/lib/seguranca/rate-limit-presets'

export type WebhookOrigem =
  | 'asaas'
  | 'infinitepay'
  | 'resend'
  | 'stripe'
  | 'whatsapp'
  | 'assinatura-digital'
  | 'pagamento'

/**
 * Tenta registrar o evento. Se já existir → duplicado.
 * Retorna { novo: true } se deve processar; { novo: false } se já processado.
 */
export async function registrarWebhookEvento(opts: {
  origem: WebhookOrigem
  eventoId: string
  resumo?: Record<string, unknown>
}): Promise<{ novo: boolean; erro?: string }> {
  const admin = tryCreateAdminClient()
  if (!admin) return { novo: true }

  const eventoId = String(opts.eventoId || '').slice(0, 200)
  if (!eventoId) return { novo: true, erro: 'evento_id_ausente' }

  const { error } = await admin.from('webhook_eventos').insert({
    origem: opts.origem,
    evento_id: eventoId,
    payload_resumo: (opts.resumo || {}) as Json,
  })

  if (error) {
    if (/unique|duplicate|webhook_eventos/i.test(error.message)) {
      return { novo: false }
    }
    return { novo: true, erro: error.message }
  }
  return { novo: true }
}

export async function rateLimitWebhook(
  origem: WebhookOrigem,
  ip?: string | null,
): Promise<{ ok: boolean; response?: Response }> {
  const r = await checarRateLimit({
    chave: `webhook:${origem}:${ip || 'any'}`,
    limite: RATE_WEBHOOK.limite,
    janelaSegundos: RATE_WEBHOOK.janelaSegundos,
    ip,
    rota: `/api/webhook-${origem}`,
  })
  if (!r.ok) {
    const { resposta429 } = await import('@/lib/seguranca/rate-limit')
    return { ok: false, response: resposta429() }
  }
  return { ok: true }
}

export async function marcarWebhookInvalido(opts: {
  origem: WebhookOrigem
  ip?: string | null
  motivo: string
}): Promise<void> {
  await registrarSegurancaEvento({
    tipo: 'webhook_invalido',
    severidade: 'alto',
    ip: opts.ip,
    rota: `/api/webhook-${opts.origem}`,
    detalhe: { motivo: opts.motivo, origem: opts.origem },
  })
}
