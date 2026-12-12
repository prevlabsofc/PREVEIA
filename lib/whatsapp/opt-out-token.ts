/**
 * Token assinado para opt-out WhatsApp sem login (LGPD).
 * Mesmo padrão de lembretes-ativacao/token-descadastro.
 */

import { createHmac, timingSafeEqual } from 'crypto'

const TTL_MS = 1000 * 60 * 60 * 24 * 365 * 2 // 2 anos

function secret(): string {
  return (
    process.env.WHATSAPP_APP_SECRET ||
    process.env.CRON_SECRET ||
    process.env.LEMBRETES_UNSUB_SECRET ||
    'marple-whatsapp-optout-dev'
  )
}

function b64url(buf: Buffer | string): string {
  const b = typeof buf === 'string' ? Buffer.from(buf, 'utf8') : buf
  return b.toString('base64url')
}

function sign(payload: string): string {
  return createHmac('sha256', secret()).update(payload).digest('base64url')
}

export function criarTokenOptOutWhatsApp(
  clientId: string,
  agora = Date.now(),
): string {
  const exp = String(agora + TTL_MS)
  const payload = `${clientId}.${exp}`
  return `${b64url(payload)}.${sign(payload)}`
}

export function verificarTokenOptOutWhatsApp(
  token: string,
): { ok: true; clientId: string } | { ok: false; erro: string } {
  const raw = String(token || '').trim()
  const parts = raw.split('.')
  if (parts.length !== 2) return { ok: false, erro: 'token inválido' }

  const [payloadB64, sig] = parts
  let payload: string
  try {
    payload = Buffer.from(payloadB64, 'base64url').toString('utf8')
  } catch {
    return { ok: false, erro: 'token inválido' }
  }

  const esperado = sign(payload)
  try {
    const a = Buffer.from(esperado)
    const b = Buffer.from(sig)
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return { ok: false, erro: 'assinatura inválida' }
    }
  } catch {
    return { ok: false, erro: 'assinatura inválida' }
  }

  const [clientId, expStr] = payload.split('.')
  if (!clientId || !expStr) return { ok: false, erro: 'token inválido' }
  const exp = Number(expStr)
  if (!Number.isFinite(exp) || Date.now() > exp) {
    return { ok: false, erro: 'token expirado' }
  }

  return { ok: true, clientId }
}

export function appBaseUrlWhatsApp(): string {
  const base = (process.env.NEXT_PUBLIC_APP_URL || 'https://marple.com.br').replace(
    /\/$/,
    '',
  )
  return base.includes('localhost') ? 'https://marple.com.br' : base || 'https://marple.com.br'
}

export function urlOptOutWhatsApp(clientId: string): string {
  const t = criarTokenOptOutWhatsApp(clientId)
  return `${appBaseUrlWhatsApp()}/whatsapp/parar?t=${encodeURIComponent(t)}`
}
