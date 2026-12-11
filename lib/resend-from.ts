/**
 * Remetente e erros seguros do Resend — sem expor chaves/API keys nos logs.
 */

const UNVERIFIED_FREE_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'hotmail.com',
  'outlook.com',
  'live.com',
  'yahoo.com',
  'yahoo.com.br',
  'icloud.com',
  'me.com',
  'aol.com',
  'protonmail.com',
  'proton.me',
])

/** Remetente canônico: sempre RESEND_FROM_EMAIL (com fallback só se ausente). */
export function resendFromEmail(fallback = 'noreply@marple.com.br'): string {
  const from = (process.env.RESEND_FROM_EMAIL || fallback).trim()
  warnIfUnverifiedFrom(from)
  return from
}

export function warnIfUnverifiedFrom(from: string): void {
  const match = from.match(/@([^>\s]+)/i)
  const domain = match?.[1]?.toLowerCase()
  if (!domain) return
  if (UNVERIFIED_FREE_DOMAINS.has(domain)) {
    console.warn(
      '[resend] RESEND_FROM_EMAIL precisa ser de um domínio verificado no Resend'
    )
  }
}

/** Remove pedaços que pareçam chaves/tokens de mensagens de erro. */
export function sanitizeResendError(err: unknown): string {
  let msg = ''
  if (err && typeof err === 'object') {
    const o = err as { message?: string; name?: string; statusCode?: number }
    if (typeof o.message === 'string') msg = o.message
    else msg = String(err)
  } else if (typeof err === 'string') {
    msg = err
  } else {
    msg = 'falha ao enviar e-mail'
  }

  msg = msg
    .replace(/re_[a-zA-Z0-9_]+/g, '[redacted]')
    .replace(/sk_[a-zA-Z0-9_]+/g, '[redacted]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/api[_-]?key[=:\s]+\S+/gi, 'api_key=[redacted]')
    .trim()

  return msg || 'falha ao enviar e-mail'
}

export function logResendError(contexto: string, err: unknown): string {
  const motivo = sanitizeResendError(err)
  console.error(`[${contexto}] falha Resend:`, motivo)
  return motivo
}
