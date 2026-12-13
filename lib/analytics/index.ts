export {
  AnalyticsEvents,
  type AnalyticsEventName,
  type AnalyticsEventProps,
  type IdentifyTraits,
} from '@/lib/analytics/events'

export {
  initPostHogBrowser,
  aplicarConsentimentoAnalytics,
  getPostHog,
  isPostHogBrowserEnabled,
  identifyAnalyticsUser,
  resetAnalyticsUser,
  trackEvent,
} from '@/lib/analytics/client'
