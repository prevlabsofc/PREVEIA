/**
 * Contador compartilhado de notificações não lidas (GET /api/notifications/unread-count).
 * Um fetch inicial + um intervalo por aba; deduplica requisições em andamento.
 */

import { CHAT_UNREAD_REFRESH_EVENT } from '@/lib/chat-unread-events'

type Listener = (count: number) => void

const POLL_MS = 60_000
/** Coalesce de refreshes forçados (ex.: realtime em rajada). */
const FORCE_COALESCE_MS = 1_500

let count = 0
let lastFetchAt = 0
let inflight: Promise<number> | null = null
let intervalId: ReturnType<typeof setInterval> | null = null
let moduleWired = false
let forceTimer: ReturnType<typeof setTimeout> | null = null
const listeners = new Set<Listener>()

function notify() {
  for (const fn of listeners) {
    try {
      fn(count)
    } catch {
      // ignore
    }
  }
}

async function doFetch(): Promise<number> {
  if (inflight) return inflight
  inflight = (async () => {
    try {
      const res = await fetch('/api/notifications/unread-count', {
        credentials: 'include',
      })
      if (res.ok) {
        const json = (await res.json()) as { count?: number }
        count = Number(json.count) || 0
        lastFetchAt = Date.now()
        notify()
      }
      return count
    } catch {
      return count
    } finally {
      inflight = null
    }
  })()
  return inflight
}

function ensureInterval() {
  if (intervalId != null || typeof window === 'undefined') return
  intervalId = setInterval(() => {
    void doFetch()
  }, POLL_MS)
}

function stopIntervalIfIdle() {
  if (listeners.size > 0) return
  if (intervalId != null) {
    clearInterval(intervalId)
    intervalId = null
  }
  if (forceTimer != null) {
    clearTimeout(forceTimer)
    forceTimer = null
  }
}

function wireModuleListeners() {
  if (moduleWired || typeof window === 'undefined') return
  moduleWired = true

  window.addEventListener(CHAT_UNREAD_REFRESH_EVENT, () => {
    scheduleForceSync()
  })

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return
    if (listeners.size === 0) return
    // Respeita o intervalo: só refetch se passou POLL_MS desde o último
    if (Date.now() - lastFetchAt >= POLL_MS) void doFetch()
  })
}

/** Agenda um sync forçado, coalescido (no máx. 1 requisição a cada FORCE_COALESCE_MS). */
function scheduleForceSync() {
  if (typeof window === 'undefined') return
  if (forceTimer != null) return
  const elapsed = Date.now() - lastFetchAt
  const wait = Math.max(0, FORCE_COALESCE_MS - elapsed)
  forceTimer = setTimeout(() => {
    forceTimer = null
    void doFetch()
  }, wait)
}

export function getNotificationsUnreadCount() {
  return count
}

export function setNotificationsUnreadCount(next: number) {
  count = Math.max(0, Math.floor(next))
  notify()
}

export function adjustNotificationsUnreadCount(delta: number) {
  count = Math.max(0, count + delta)
  notify()
}

/**
 * Sync com a API. Sempre deduplica inflight.
 * `force` agenda refresh (coalesce); sem force, respeita o intervalo de poll se já houver dado.
 */
export async function syncNotificationsUnread(force = false): Promise<number> {
  if (!force && lastFetchAt > 0 && Date.now() - lastFetchAt < POLL_MS) {
    return count
  }
  if (force && inflight) return inflight
  if (force && lastFetchAt > 0 && Date.now() - lastFetchAt < FORCE_COALESCE_MS) {
    scheduleForceSync()
    return count
  }
  return doFetch()
}

/**
 * Assinatura compartilhada: 1º listener dispara fetch inicial + intervalo;
 * listeners seguintes só recebem o cache. Cleanup para timers quando zerar.
 */
export function subscribeNotificationsUnread(onChange: Listener): () => void {
  wireModuleListeners()
  listeners.add(onChange)
  onChange(count)

  if (listeners.size === 1) {
    void doFetch()
    ensureInterval()
  }

  return () => {
    listeners.delete(onChange)
    stopIntervalIfIdle()
  }
}
