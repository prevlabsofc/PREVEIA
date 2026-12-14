'use client'

import { useEffect } from 'react'
import { useAuth } from '@/components/providers/AuthProvider'
import { useProfile } from '@/components/providers/profile-hooks'

/**
 * Identifica usuário no PostHog/Sentry apenas por id + escritório + plano.
 * Deve viver sob AuthProvider + ProfileProvider.
 * Imports dinâmicos evitam TDZ com analytics/sentry no chunk global.
 */
export function AnalyticsIdentity() {
  const { user, ready: authReady } = useAuth()
  const { lawyer, ready: profileReady } = useProfile()

  useEffect(() => {
    if (!authReady) return

    let cancelled = false

    void (async () => {
      const [{ identifyAnalyticsUser, resetAnalyticsUser }, sentry] =
        await Promise.all([
          import('@/lib/analytics/client'),
          import('@/lib/monitoring/sentry'),
        ])
      if (cancelled) return

      if (!user?.id) {
        resetAnalyticsUser()
        sentry.clearSentryUserContext()
        return
      }

      const officeId = lawyer?.office_id || null
      const plan = lawyer?.plan ? String(lawyer.plan) : null

      identifyAnalyticsUser(user.id, {
        office_id: officeId,
        plan,
      })
      sentry.setSentryUserContext({ userId: user.id, officeId })
    })()

    return () => {
      cancelled = true
    }
  }, [authReady, profileReady, user?.id, lawyer?.office_id, lawyer?.plan])

  return null
}
