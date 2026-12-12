'use client'

import { useEffect } from 'react'
import { useAuth } from '@/components/providers/AuthProvider'
import { useProfile } from '@/components/providers/ProfileProvider'
import { useOfficeScopeOptional } from '@/components/providers/OfficeProvider'
import {
  identifyAnalyticsUser,
  resetAnalyticsUser,
} from '@/lib/analytics/client'
import {
  clearSentryUserContext,
  setSentryUserContext,
} from '@/lib/monitoring/sentry'

/**
 * Identifica usuário no PostHog/Sentry apenas por id + escritório + plano.
 * Deve viver sob AuthProvider + ProfileProvider (+ Office opcional).
 */
export function AnalyticsIdentity() {
  const { user, ready: authReady } = useAuth()
  const { lawyer, ready: profileReady } = useProfile()
  const officeScope = useOfficeScopeOptional()

  useEffect(() => {
    if (!authReady) return

    if (!user?.id) {
      resetAnalyticsUser()
      clearSentryUserContext()
      return
    }

    const officeId =
      officeScope?.selectedOfficeId ||
      lawyer?.office_id ||
      null
    const plan = lawyer?.plan ? String(lawyer.plan) : null

    identifyAnalyticsUser(user.id, {
      office_id: officeId,
      plan,
    })
    setSentryUserContext({ userId: user.id, officeId })
  }, [
    authReady,
    profileReady,
    user?.id,
    lawyer?.office_id,
    lawyer?.plan,
    officeScope?.selectedOfficeId,
  ])

  return null
}
