'use client'

/**
 * Um único estado de auth no browser (evita getUser() em cada componente).
 */

import type { User } from '@supabase/supabase-js'
import { getBrowserSupabase } from '@/lib/supabase/client'

type Listener = (user: User | null) => void

let user: User | null = null
let ready = false
const listeners = new Set<Listener>()
let wired = false

function emit() {
  for (const fn of listeners) {
    try {
      fn(user)
    } catch {
      // ignore
    }
  }
}

function ensureWired() {
  if (wired || typeof window === 'undefined') return
  wired = true
  const supabase = getBrowserSupabase()

  void supabase.auth.getSession().then(({ data: { session } }) => {
    user = session?.user ?? null
    ready = true
    emit()
  })

  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((_event, session) => {
    user = session?.user ?? null
    ready = true
    emit()
  })

  window.addEventListener('beforeunload', () => subscription.unsubscribe())
}

export function subscribeBrowserAuth(onChange: Listener): () => void {
  ensureWired()
  listeners.add(onChange)
  if (ready) onChange(user)
  return () => {
    listeners.delete(onChange)
  }
}

export function getBrowserAuthUser() {
  ensureWired()
  return user
}