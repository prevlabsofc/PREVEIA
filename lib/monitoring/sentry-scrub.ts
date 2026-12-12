/**
 * Scrubbing LGPD para eventos Sentry: sem CPF, NB, nomes de clientes,
 * conteúdo de documentos/laudos nem corpos de requisições de IA.
 */

const CPF_RE = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g
/** NB previdenciário típico (10 dígitos) e variações com pontuação. */
const NB_RE = /\b\d{1,3}\.?\d{3}\.?\d{3}[-/]?\d{1,2}\b/g
const EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi

const SENSITIVE_KEY_RE =
  /^(cpf|nb|nome|name|full_?name|cliente|client_?name|client_?id|email|phone|telefone|whatsapp|endereco|address|documento|laudo|pericia|cnis|conteudo|content|body|messages|message|formData|form_data|texto|text|prompt|input|password|senha|token|authorization)$/i

const REDACTED = '[Filtrado]'

export function scrubString(value: string): string {
  return value
    .replace(CPF_RE, REDACTED)
    .replace(EMAIL_RE, REDACTED)
    .replace(NB_RE, REDACTED)
}

export function scrubValue(value: unknown, depth = 0): unknown {
  if (depth > 8) return REDACTED
  if (value == null) return value
  if (typeof value === 'string') return scrubString(value)
  if (typeof value === 'number' || typeof value === 'boolean') return value
  if (Array.isArray(value)) {
    return value.map((item) => scrubValue(item, depth + 1))
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(key)) {
        out[key] = REDACTED
        continue
      }
      out[key] = scrubValue(raw, depth + 1)
    }
    return out
  }
  return value
}

type SentryEventLike = {
  request?: {
    data?: unknown
    headers?: Record<string, string>
    cookies?: unknown
    query_string?: unknown
  }
  user?: {
    id?: string | number
    email?: string | null
    username?: string | null
    ip_address?: string | null
    [key: string]: unknown
  }
  extra?: Record<string, unknown>
  contexts?: Record<string, unknown>
  breadcrumbs?: Array<{ message?: string; data?: Record<string, unknown> }>
  exception?: {
    values?: Array<{ value?: string }>
  }
  message?: string
}

/** beforeSend compartilhado (cliente, servidor e edge). */
export function scrubSentryEvent<T extends SentryEventLike>(
  event: T,
): T | null {
  if (event.request) {
    // Nunca enviar corpo de requisição (inclui prompts / laudos / formulários).
    delete event.request.data
    if (event.request.headers) {
      const headers = { ...event.request.headers }
      for (const key of Object.keys(headers)) {
        if (/authorization|cookie|x-api-key|api-key/i.test(key)) {
          headers[key] = REDACTED
        }
      }
      event.request.headers = headers
    }
    delete event.request.cookies
    if (typeof event.request.query_string === 'string') {
      event.request.query_string = scrubString(event.request.query_string)
    }
  }

  if (event.user) {
    const id = event.user.id
    event.user = id ? { id } : undefined
  }

  if (event.extra) {
    event.extra = scrubValue(event.extra) as Record<string, unknown>
  }

  if (event.contexts) {
    event.contexts = scrubValue(event.contexts) as Record<string, unknown>
  }

  if (event.breadcrumbs) {
    for (const crumb of event.breadcrumbs) {
      if (crumb.message) crumb.message = scrubString(crumb.message)
      if (crumb.data) {
        crumb.data = scrubValue(crumb.data) as Record<string, unknown>
      }
    }
  }

  if (event.exception?.values) {
    for (const ex of event.exception.values) {
      if (ex.value) ex.value = scrubString(ex.value)
    }
  }

  if (typeof event.message === 'string') {
    event.message = scrubString(event.message)
  }

  return event
}

export function sentryRelease(): string | undefined {
  return (
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ||
    process.env.SENTRY_RELEASE ||
    undefined
  )
}

export function sentryDsn(): string | undefined {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN?.trim()
  return dsn || undefined
}
