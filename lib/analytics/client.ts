'use client'

/**
 * Helpers PostHog no browser — no-op se KEY/HOST ausentes.
 */

import posthog from 'posthog-js'
import type {
  AnalyticsEventName,
  AnalyticsEventProps,
  IdentifyTraits,
} from '@/lib/analytics/events'
import { analyticsPermitido } from '@/lib/cookies/consent'

let initialized = false

export function isPostHogBrowserEnabled(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim() &&
      process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim(),
  )
}

export function initPostHogBrowser(): typeof posthog | null {
  if (typeof window === 'undefined') return null
  if (!isPostHogBrowserEnabled()) return null
  if (!analyticsPermitido()) return null
  if (initialized) return posthog

  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY!.trim()
  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST!.trim()

  posthog.init(key, {
    api_host: host,
    person_profiles: 'identified_only',
    capture_pageview: true,
    capture_pageleave: true,
    // Autocapture só de cliques; textos mascarados.
    autocapture: {
      dom_event_allowlist: ['click'],
      element_allowlist: ['a', 'button', 'input', 'select', 'textarea', 'label'],
      css_selector_allowlist: ['[data-ph-capture]'],
    },
    mask_all_text: true,
    mask_all_element_attributes: true,
    disable_session_recording: true,
    persistence: 'localStorage+cookie',
    loaded: (ph) => {
      ph.opt_in_capturing()
    },
  })

  initialized = true
  return posthog
}

export function aplicarConsentimentoAnalytics(permitido: boolean): void {
  if (!isPostHogBrowserEnabled()) return
  if (permitido) {
    initPostHogBrowser()
    if (initialized) posthog.opt_in_capturing()
    return
  }
  if (initialized) {
    posthog.opt_out_capturing()
  }
}

export function getPostHog(): typeof posthog | null {
  if (!isPostHogBrowserEnabled()) return null
  if (!initialized) return initPostHogBrowser()
  return posthog
}

export function identifyAnalyticsUser(
  userId: string,
  traits?: IdentifyTraits,
): void {
  const ph = getPostHog()
  if (!ph) return
  const props: Record<string, string> = {}
  if (traits?.office_id) props.office_id = traits.office_id
  if (traits?.plan) props.plan = traits.plan
  ph.identify(userId, props)
}

export function resetAnalyticsUser(): void {
  const ph = getPostHog()
  if (!ph) return
  ph.reset()
}

export function trackEvent<E extends AnalyticsEventName>(
  event: E,
  props?: AnalyticsEventProps[E],
): void {
  const ph = getPostHog()
  if (!ph) return
  ph.capture(event, props ?? {})
}
