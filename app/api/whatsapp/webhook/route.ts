/**
 * Webhook Meta WhatsApp Cloud API.
 * GET — verificação (hub.challenge) com WHATSAPP_VERIFY_TOKEN.
 * POST — status + mensagens inbound; valida HMAC (X-Hub-Signature-256).
 */

import { tryCreateAdminClient } from '@/lib/supabase/admin'
import { whatsappConfig, whatsappHabilitado } from '@/lib/whatsapp/config'
import {
  verificarAssinaturaMeta,
  verificarChallengeGet,
} from '@/lib/whatsapp/cloud-api'
import { processarWebhookWhatsApp } from '@/lib/whatsapp/processar-webhook'
import { ipDaRequisicao } from '@/lib/planos/anti-abuso'
import {
  marcarWebhookInvalido,
  rateLimitWebhook,
  registrarWebhookEvento,
} from '@/lib/seguranca/webhook-idempotencia'
import { createHash } from 'crypto'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  if (!whatsappHabilitado()) {
    return new Response('WhatsApp desligado', { status: 503 })
  }

  const url = new URL(req.url)
  const mode = url.searchParams.get('hub.mode')
  const token = url.searchParams.get('hub.verify_token')
  const challenge = url.searchParams.get('hub.challenge')

  const ok = verificarChallengeGet(mode, token, challenge)
  if (ok == null) {
    return new Response('Forbidden', { status: 403 })
  }
  return new Response(ok, {
    status: 200,
    headers: { 'Content-Type': 'text/plain' },
  })
}

export async function POST(req: Request) {
  const ip = ipDaRequisicao(req)
  const rl = await rateLimitWebhook('whatsapp', ip)
  if (!rl.ok && rl.response) return rl.response

  if (!whatsappHabilitado()) {
    return Response.json({ error: 'desligado' }, { status: 503 })
  }

  const cfg = whatsappConfig()
  if (!cfg) {
    return Response.json({ error: 'desligado' }, { status: 503 })
  }

  const rawBody = await req.text()
  const signature =
    req.headers.get('x-hub-signature-256') ||
    req.headers.get('X-Hub-Signature-256')

  if (!verificarAssinaturaMeta(rawBody, signature, cfg.appSecret)) {
    await marcarWebhookInvalido({
      origem: 'whatsapp',
      ip,
      motivo: 'assinatura_invalida',
    })
    return Response.json({ error: 'assinatura_invalida' }, { status: 401 })
  }

  const eventoId = createHash('sha256').update(rawBody).digest('hex').slice(0, 64)
  const idem = await registrarWebhookEvento({
    origem: 'whatsapp',
    eventoId,
  })
  if (!idem.novo) {
    return Response.json({ ok: true, duplicate: true })
  }

  let body: unknown
  try {
    body = JSON.parse(rawBody) as unknown
  } catch {
    return Response.json({ error: 'json_invalido' }, { status: 400 })
  }

  const admin = tryCreateAdminClient()
  if (!admin) {
    return Response.json({ error: 'config' }, { status: 503 })
  }

  try {
    const result = await processarWebhookWhatsApp(admin, body)
    return Response.json({ ok: true, ...result })
  } catch (e: unknown) {
    console.error(
      '[whatsapp/webhook]',
      e instanceof Error ? e.message : e,
    )
    // Meta retenta em 5xx; preferimos ack para não loopar em bugs não críticos
    return Response.json({ ok: true, soft_error: true })
  }
}
