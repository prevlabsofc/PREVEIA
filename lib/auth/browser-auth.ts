'use client'

/**
 * Um único estado de auth no browser (evita getUser()/getSession() em cada componente).
 */

import type { Session, User } from '@supabase/supabase-js'
import { getBrowserSupabase } from '@/lib/supabase/client'

export type AuthSnapshot = { user: User | null; session: Session | null }
type UserListener = (user: User | null) => void
type SnapListener = (snap: AuthSnapshot) => void

let user: User | null = null
let session: Session | null = null
let ready = false
const userListeners = new Set<UserListener>()
const snapListeners = new Set<SnapListener>()
let wired = false
let readyWaiters: Array<(snap: AuthSnapshot) => void> = []

function snapshot(): AuthSnapshot {
  return { user, session }
}

function emit() {
  const snap = snapshot()
  for (const fn of userListeners) {
    try {
      fn(user)
    } catch {
      // ignore
    }
  }
  for (const fn of snapListeners) {
    try {
      fn(snap)
    } catch {
      // ignore
    }
  }
  if (ready && readyWaiters.length) {
    const waiters = readyWaiters
    readyWaiters = []
    for (const w of waiters) {
      try {
        w(snap)
      } catch {
        // ignore
      }
    }
  }
}

function ensureWired() {
  if (wired || typeof window === 'undefined') return
  wired = true
  const supabase = getBrowserSupabase()

  void supabase.auth.getSession().then(({ data: { session: s } }) => {
    session = s
    user = s?.user ?? null
    ready = true
    emit()
  })

  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((_event, s) => {
    session = s
    user = s?.user ?? null
    ready = true
    emit()
  })

  window.addEventListener('beforeunload', () => subscription.unsubscribe())
}

/** Callback recebe User | null (API legada). */
export function subscribeBrowserAuth(onChange: UserListener): () => void {
  ensureWired()
  userListeners.add(onChange)
  if (ready) onChange(user)
  return () => {
    userListeners.delete(onChange)
  }
}

/** Callback recebe { user, session }. */
export function subscribeBrowserAuthFull(onChange: SnapListener): () => void {
  ensureWired()
  snapListeners.add(onChange)
  if (ready) onChange(snapshot())
  return () => {
    snapListeners.delete(onChange)
  }
}

export function getBrowserAuthUser() {
  ensureWired()
  return user
}

export function getBrowserAuthSession() {
  ensureWired()
  return session
}

export function isBrowserAuthReady() {
  ensureWired()
  return ready
}

/** Aguarda o 1º getSession/onAuthStateChange — substitui getUser() no client. */
export function waitForBrowserAuth(): Promise<AuthSnapshot> {
  ensureWired()
  if (ready) return Promise.resolve(snapshot())
  return new Promise((resolve) => {
    readyWaiters.push(resolve)
  })
}
