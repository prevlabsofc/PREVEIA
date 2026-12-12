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
      process.env.VERCEL_ENV ||
      process.env.NODE_ENV,
    tracesSampleRate: 0.1,
    beforeSend(event) {
      return scrubSentryEvent(event) as typeof event | null
    },
  })
}
