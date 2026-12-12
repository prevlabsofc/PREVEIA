/**
 * PostHog no servidor (Node) — no-op se KEY/HOST ausentes.
 * Não usar no Edge / client.
 */

import 'server-only'
import { PostHog } from 'posthog-node'
import type {
  AnalyticsEventName,
  AnalyticsEventProps,
} from '@/lib/analytics/events'

let client: PostHog | null = null
let disabled = false

function isEnabled(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim() &&
      process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim(),
  )
}

function getClient(): PostHog | null {
  if (disabled) return null
  if (!isEnabled()) {
    disabled = true
    return null
  }
  if (client) return client

  client = new PostHog(process.env.NEXT_PUBLIC_POSTHOG_KEY!.trim(), {
    host: process.env.NEXT_PUBLIC_POSTHOG_HOST!.trim(),
    flushAt: 1,
    flushInterval: 0,
  })
  return client
}

export function trackServerEvent<E extends AnalyticsEventName>(
  distinctId: string | null | undefined,
  event: E,
  props?: AnalyticsEventProps[E],
): void {
  const ph = getClient()
  if (!ph) return
  const id = (distinctId || '').trim() || 'anonymous'
  try {
    ph.capture({
      distinctId: id,
      event,
      properties: {
        ...(props ?? {}),
        $geoip_disable: true,
      },
    })
  } catch (err) {
    console.error('[analytics] falha ao capturar evento:', event, err)
  }
}

/** Flush opcional (webhooks / scripts curtos). */
export async function flushAnalytics(): Promise<void> {
  if (!client) return
  try {
    await client.flush()
  } catch {
    /* ignore */
  }
}
