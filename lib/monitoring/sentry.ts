/**
 * Helpers Sentry — no-op seguro quando DSN ausente.
 */

import * as Sentry from '@sentry/nextjs'
import { sentryDsn } from '@/lib/monitoring/sentry-scrub'

export function isSentryEnabled(): boolean {
  return Boolean(sentryDsn())
}

/** Identifica só por id do usuário (+ tag de escritório). Sem e-mail/nome. */
export function setSentryUserContext(opts: {
  userId: string
  officeId?: string | null
}): void {
  if (!isSentryEnabled()) return
  Sentry.setUser({ id: opts.userId })
  if (opts.officeId) {
    Sentry.setTag('office_id', opts.officeId)
  } else {
    Sentry.setTag('office_id', '')
  }
}

export function clearSentryUserContext(): void {
  if (!isSentryEnabled()) return
  Sentry.setUser(null)
}

export function captureException(
  error: unknown,
  context?: {
    tags?: Record<string, string>
    extra?: Record<string, unknown>
    level?: Sentry.SeverityLevel
  },
): string | undefined {
  if (!isSentryEnabled()) return undefined
  let eventId: string | undefined
  Sentry.withScope((scope) => {
    if (context?.tags) {
      for (const [k, v] of Object.entries(context.tags)) {
        scope.setTag(k, v)
      }
    }
    if (context?.extra) {
      for (const [k, v] of Object.entries(context.extra)) {
        scope.setExtra(k, v)
      }
    }
    if (context?.level) scope.setLevel(context.level)
    eventId = scope.captureException(error)
  })
  return eventId
}

export function captureMessage(
  message: string,
  level: Sentry.SeverityLevel = 'info',
): void {
  if (!isSentryEnabled()) return
  Sentry.captureMessage(message, level)
}
