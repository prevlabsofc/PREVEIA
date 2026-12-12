'use client'

import { useEffect, type ReactNode } from 'react'
import {
  initPostHogBrowser,
  isPostHogBrowserEnabled,
} from '@/lib/analytics/client'

/**
 * Inicializa PostHog no cliente. Sem KEY/HOST → children sem side-effects.
 */
export function PostHogProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    if (!isPostHogBrowserEnabled()) return
    initPostHogBrowser()
  }, [])

  return <>{children}</>
}
