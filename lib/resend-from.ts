/**
 * Remetente e erros seguros do Resend — sem expor chaves/API keys nos logs.
 */

/** Remetente padrão do domínio verificado marple.com.br. */
export const RESEND_FROM_DEFAULT = 'Marple <convites@marple.com.br>'

/** Reply-To padrão — troque aqui se precisar. */
export const RESEND_REPLY_TO = 'contato@marple.com.br'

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

function domainFromAddress(from: string): string | null {
  const match = from.match(/@([^>\s]+)/i)
  return match?.[1]?.toLowerCase() ?? null
}

function isUnverifiedFreeDomain(from: string): boolean {
  const domain = domainFromAddress(from)
  if (!domain) return true
  return UNVERIFIED_FREE_DOMAINS.has(domain)
}

/**
 * Remetente canônico: RESEND_FROM_EMAIL, ou padrão Marple se vazio
 * ou se for domínio gratuito (gmail/hotmail/outlook/etc.).
 */
export function resendFromEmail(_ignored?: string): string {
  const from = (process.env.RESEND_FROM_EMAIL || '').trim()
  if (!from || isUnverifiedFreeDomain(from)) {
    return RESEND_FROM_DEFAULT
  }
  return from
}

export function warnIfUnverifiedFrom(from: string): void {
  if (isUnverifiedFreeDomain(from)) {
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
