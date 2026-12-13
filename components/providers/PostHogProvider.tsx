'use client'

import { useEffect, type ReactNode } from 'react'
import {
  aplicarConsentimentoAnalytics,
  initPostHogBrowser,
  isPostHogBrowserEnabled,
} from '@/lib/analytics/client'
import {
  COOKIE_CONSENT_EVENT,
  analyticsPermitido,
  type CookieConsent,
} from '@/lib/cookies/consent'

/**
 * Inicializa PostHog só após consentimento de analytics.
 */
export function PostHogProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    if (!isPostHogBrowserEnabled()) return
    if (analyticsPermitido()) initPostHogBrowser()

    const onConsent = (ev: Event) => {
      const detail = (ev as CustomEvent<CookieConsent>).detail
      aplicarConsentimentoAnalytics(Boolean(detail?.analytics))
    }
    window.addEventListener(COOKIE_CONSENT_EVENT, onConsent)
    return () => window.removeEventListener(COOKIE_CONSENT_EVENT, onConsent)
  }, [])

  return <>{children}</>
}
