import { createHmac, timingSafeEqual } from 'crypto'

const TTL_MS = 1000 * 60 * 60 * 24 * 365 // 1 ano

function secret(): string {
  return (
    process.env.LEMBRETES_UNSUB_SECRET ||
    process.env.CRON_SECRET ||
    process.env.RESEND_API_KEY ||
    'marple-lembretes-dev'
  )
}

function b64url(buf: Buffer | string): string {
  const b = typeof buf === 'string' ? Buffer.from(buf, 'utf8') : buf
  return b.toString('base64url')
}

function sign(payload: string): string {
  return createHmac('sha256', secret()).update(payload).digest('base64url')
}

/** Token assinado sem login: userId + expiração. */
export function criarTokenDescadastro(userId: string, agora = Date.now()): string {
  const exp = String(agora + TTL_MS)
  const payload = `${userId}.${exp}`
  return `${b64url(payload)}.${sign(payload)}`
}

export function verificarTokenDescadastro(
  token: string
): { ok: true; userId: string } | { ok: false; erro: string } {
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

  const [userId, expStr] = payload.split('.')
  if (!userId || !expStr) return { ok: false, erro: 'token inválido' }
  const exp = Number(expStr)
  if (!Number.isFinite(exp) || Date.now() > exp) {
    return { ok: false, erro: 'token expirado' }
  }

  return { ok: true, userId }
}

export function appBaseUrl(): string {
  const base = (process.env.NEXT_PUBLIC_APP_URL || 'https://marple.com.br').replace(/\/$/, '')
  return base.includes('localhost') ? 'https://marple.com.br' : base || 'https://marple.com.br'
}

export function urlDescadastro(userId: string): string {
  const t = criarTokenDescadastro(userId)
  return `${appBaseUrl()}/lembretes/descadastrar?t=${encodeURIComponent(t)}`
}
