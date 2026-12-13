/**
 * TOTP (RFC 6238) com Node crypto — 2FA admin (SEC-2).
 * Segredo armazenado criptografado com ADMIN_TOTP_ENCRYPTION_KEY (ou derivado).
 */

import {
  createHmac,
  randomBytes,
  createCipheriv,
  createDecipheriv,
  timingSafeEqual,
  createHash,
} from 'crypto'
import { tryCreateAdminClient } from '@/lib/supabase/admin'

const PERIOD = 30
const DIGITS = 6

function encryptionKey(): Buffer {
  const raw =
    process.env.ADMIN_TOTP_ENCRYPTION_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    'dev-inseguro-totp-key'
  return createHash('sha256').update(raw).digest()
}

export function gerarSecretTotp(): string {
  // Base32 sem padding
  const buf = randomBytes(20)
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  let bits = 0
  let value = 0
  let out = ''
  for (const b of buf) {
    value = (value << 8) | b
    bits += 8
    while (bits >= 5) {
      out += alphabet[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) out += alphabet[(value << (5 - bits)) & 31]
  return out
}

function base32Decode(secret: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  const cleaned = secret.replace(/=+$/, '').toUpperCase().replace(/[^A-Z2-7]/g, '')
  let bits = 0
  let value = 0
  const out: number[] = []
  for (const c of cleaned) {
    const idx = alphabet.indexOf(c)
    if (idx < 0) continue
    value = (value << 5) | idx
    bits += 5
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff)
      bits -= 8
    }
  }
  return Buffer.from(out)
}

export function gerarCodigoTotp(secretBase32: string, atMs = Date.now()): string {
  const key = base32Decode(secretBase32)
  const counter = Math.floor(atMs / 1000 / PERIOD)
  const buf = Buffer.alloc(8)
  buf.writeBigUInt64BE(BigInt(counter))
  const hmac = createHmac('sha1', key).update(buf).digest()
  const offset = hmac[hmac.length - 1]! & 0x0f
  const code =
    ((hmac[offset]! & 0x7f) << 24) |
    ((hmac[offset + 1]! & 0xff) << 16) |
    ((hmac[offset + 2]! & 0xff) << 8) |
    (hmac[offset + 3]! & 0xff)
  return String(code % 10 ** DIGITS).padStart(DIGITS, '0')
}

export function verificarCodigoTotp(
  secretBase32: string,
  codigo: string,
  window = 1,
): boolean {
  const expected = String(codigo || '').replace(/\s/g, '')
  if (!/^\d{6}$/.test(expected)) return false
  const now = Date.now()
  for (let w = -window; w <= window; w++) {
    const cand = gerarCodigoTotp(secretBase32, now + w * PERIOD * 1000)
    const a = Buffer.from(cand)
    const b = Buffer.from(expected)
    if (a.length === b.length && timingSafeEqual(a, b)) return true
  }
  return false
}

export function criptografarSecret(secret: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv)
  const enc = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return `v1:${iv.toString('base64url')}:${tag.toString('base64url')}:${enc.toString('base64url')}`
}

export function descriptografarSecret(payload: string): string {
  const parts = payload.split(':')
  if (parts[0] !== 'v1' || parts.length !== 4) {
    throw new Error('secret_totp_invalido')
  }
  const iv = Buffer.from(parts[1]!, 'base64url')
  const tag = Buffer.from(parts[2]!, 'base64url')
  const data = Buffer.from(parts[3]!, 'base64url')
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8')
}

export function otpauthUrl(opts: {
  secret: string
  email: string
  issuer?: string
}): string {
  const issuer = encodeURIComponent(opts.issuer || 'Marple Admin')
  const label = encodeURIComponent(opts.email)
  return `otpauth://totp/${issuer}:${label}?secret=${opts.secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`
}

export async function statusTotpAdmin(userId: string): Promise<{
  configurado: boolean
  habilitado: boolean
}> {
  const admin = tryCreateAdminClient()
  if (!admin) return { configurado: false, habilitado: false }
  const { data } = await admin
    .from('admin_totp')
    .select('habilitado')
    .eq('user_id', userId)
    .maybeSingle()
  return {
    configurado: Boolean(data),
    habilitado: Boolean(data?.habilitado),
  }
}

export async function exigirTotpAdmin(opts: {
  userId: string
  codigo: string | null | undefined
}): Promise<{ ok: true } | { ok: false; codigo: string; message: string }> {
  const admin = tryCreateAdminClient()
  if (!admin) {
    // Sem service role em dev: não bloquear
    return { ok: true }
  }

  const { data } = await admin
    .from('admin_totp')
    .select('secret_encrypted, habilitado')
    .eq('user_id', opts.userId)
    .maybeSingle()

  if (!data || !data.habilitado) {
    return {
      ok: false,
      codigo: 'totp_obrigatorio',
      message: 'Configure a autenticação em duas etapas (2FA) para acessar o admin.',
    }
  }

  try {
    const secret = descriptografarSecret(String(data.secret_encrypted))
    if (!verificarCodigoTotp(secret, String(opts.codigo || ''))) {
      return {
        ok: false,
        codigo: 'totp_invalido',
        message: 'Código 2FA inválido.',
      }
    }
    return { ok: true }
  } catch {
    return {
      ok: false,
      codigo: 'totp_erro',
      message: 'Falha ao validar 2FA.',
    }
  }
}
