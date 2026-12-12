import * as Sentry from '@sentry/nextjs'
import {
  scrubSentryEvent,
  sentryDsn,
  sentryRelease,
} from '@/lib/monitoring/sentry-scrub'

const dsn = sentryDsn()

if (dsn) {
  Sentry.init({
    dsn,
    release: sentryRelease(),
    environment:
      process.env.SENTRY_ENVIRONMENT ||
      process.env.NEXT_PUBLIC_VERCEL_ENV ||
      process.env.NODE_ENV,
    tracesSampleRate: 0.1,
    // Session Replay desligado (LGPD).
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 0,
    beforeSend(event) {
      return scrubSentryEvent(event) as typeof event | null
    },
  })
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart
