/**
 * Cliente mínimo da WhatsApp Cloud API (Meta Graph).
 * Envio de template + verificação HMAC do webhook.
 */

import { createHmac, timingSafeEqual } from 'crypto'
import {
  whatsappConfig,
  whatsappGraphBaseUrl,
  type WhatsAppEnvConfig,
} from '@/lib/whatsapp/config'
import type { TemplateParam, WhatsAppTemplateId } from '@/lib/whatsapp/tipos'
import { WHATSAPP_TEMPLATE_NOMES } from '@/lib/whatsapp/tipos'

export type CloudApiSendResult =
  | { ok: true; wamid: string | null; raw: unknown }
  | { ok: false; erro: string; status: number; raw: unknown }

export function verificarAssinaturaMeta(
  rawBody: string,
  signatureHeader: string | null,
  appSecret?: string,
): boolean {
  const secret = (appSecret || whatsappConfig()?.appSecret || '').trim()
  if (!secret || !signatureHeader) return false

  const expected = signatureHeader.startsWith('sha256=')
    ? signatureHeader.slice('sha256='.length).trim()
    : signatureHeader.trim()

  const digest = createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex')

  try {
    const a = Buffer.from(digest, 'utf8')
    const b = Buffer.from(expected, 'utf8')
    if (a.length !== b.length) return false
    return timingSafeEqual(a, b)
  } catch {
    return false
  }
}

export function verificarChallengeGet(
  mode: string | null,
  token: string | null,
  challenge: string | null,
  cfg?: WhatsAppEnvConfig | null,
): string | null {
  const config = cfg === undefined ? whatsappConfig() : cfg
  if (!config) return null
  if (mode !== 'subscribe') return null
  if (!token || token !== config.verifyToken) return null
  if (!challenge) return null
  return challenge
}

function montarParametros(textos: string[]): TemplateParam[] {
  return textos.map((t) => ({
    type: 'text',
    text: String(t || '').slice(0, 1024) || '-',
  }))
}

/**
 * Envia mensagem de template aprovado na Meta.
 * @see https://developers.facebook.com/docs/whatsapp/cloud-api/guides/send-message-templates
 */
export async function enviarTemplateCloudApi(opts: {
  toE164: string
  templateId: WhatsAppTemplateId
  parametros: string[]
  idioma?: string
  cfg?: WhatsAppEnvConfig | null
}): Promise<CloudApiSendResult> {
  const config = opts.cfg === undefined ? whatsappConfig() : opts.cfg
  if (!config) {
    return { ok: false, erro: 'WhatsApp desligado (envs ausentes)', status: 503, raw: null }
  }

  const nome = WHATSAPP_TEMPLATE_NOMES[opts.templateId]
  const body = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: opts.toE164,
    type: 'template',
    template: {
      name: nome,
      language: { code: opts.idioma || 'pt_BR' },
      components:
        opts.parametros.length > 0
          ? [
              {
                type: 'body',
                parameters: montarParametros(opts.parametros),
              },
            ]
          : [],
    },
  }

  const url = `${whatsappGraphBaseUrl()}/${config.phoneId}/messages`
  let res: Response
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })
  } catch (e: unknown) {
    return {
      ok: false,
      erro: e instanceof Error ? e.message : 'falha de rede',
      status: 0,
      raw: null,
    }
  }

  const raw: unknown = await res.json().catch(() => null)
  if (!res.ok) {
    const msg =
      raw &&
      typeof raw === 'object' &&
      'error' in raw &&
      raw.error &&
      typeof raw.error === 'object' &&
      'message' in raw.error
        ? String((raw.error as { message?: unknown }).message || 'erro Meta')
        : `HTTP ${res.status}`
    return { ok: false, erro: msg, status: res.status, raw }
  }

  const wamid =
    raw &&
    typeof raw === 'object' &&
    'messages' in raw &&
    Array.isArray((raw as { messages?: unknown }).messages) &&
    (raw as { messages: Array<{ id?: string }> }).messages[0]?.id
      ? String((raw as { messages: Array<{ id?: string }> }).messages[0].id)
      : null

  return { ok: true, wamid, raw }
}
