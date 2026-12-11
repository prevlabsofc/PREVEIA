/** TTL de convite por link (minutos). E-mail não usa este TTL. */
export const OFFICE_INVITE_LINK_TTL_MINUTES = 10

const LINK_TTL_MS = OFFICE_INVITE_LINK_TTL_MINUTES * 60_000

export function expiresAtForLinkInvite(from: Date = new Date()): string {
  return new Date(from.getTime() + LINK_TTL_MS).toISOString()
}

/** URL canônica do convite de escritório (produção: marple.com.br/convite/CODIGO). */
export function invitePublicPath(code: string): string {
  return `/convite/${encodeURIComponent(code.trim())}`
}

export function invitePublicUrl(code: string, origin?: string | null): string {
  const base = (
    origin ||
    process.env.NEXT_PUBLIC_APP_URL ||
    'https://marple.com.br'
  ).replace(/\/$/, '')
  return `${base}${invitePublicPath(code)}`
}

/**
 * Contagem mm:ss só quando faltar menos de 10 minutos.
 * Caso contrário retorna null (UI deve mostrar "Expirado").
 */
export function formatCountdown(ms: number): string | null {
  if (!Number.isFinite(ms) || ms <= 0 || ms > LINK_TTL_MS) return null
  const totalSec = Math.ceil(ms / 1000)
  const m = Math.floor(totalSec / 60)
  const s = totalSec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function inviteIsExpired(
  status: string | null | undefined,
  expiresAt: string | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (status === 'expirado') return true
  if (!expiresAt) return false
  const left = new Date(expiresAt).getTime() - nowMs
  // Links com TTL residual absurdo (ex.: 7 dias de antes da regra) → expirados
  if (left > LINK_TTL_MS) return true
  return left < 0
}

export function generateInviteCode(length = 8): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let out = ''
  const bytes = new Uint8Array(length)
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes)
  } else {
    for (let i = 0; i < length; i++) bytes[i] = Math.floor(Math.random() * 256)
  }
  for (let i = 0; i < length; i++) out += alphabet[bytes[i]! % alphabet.length]
  return out
}
