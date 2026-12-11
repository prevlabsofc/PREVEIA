/** TTL de convite por link (minutos). E-mail não usa este TTL. */
export const OFFICE_INVITE_LINK_TTL_MINUTES = 10

export function expiresAtForLinkInvite(from: Date = new Date()): string {
  return new Date(from.getTime() + OFFICE_INVITE_LINK_TTL_MINUTES * 60_000).toISOString()
}

export function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000))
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
  return new Date(expiresAt).getTime() < nowMs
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
