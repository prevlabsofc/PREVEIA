'use client'

/**
 * Único AuthProvider do app. Componentes leem daqui via useAuth() —
 * nenhum getUser()/getSession() por conta própria no client.
 */

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Session, User } from '@supabase/supabase-js'
import {
  getBrowserAuthSession,
  getBrowserAuthUser,
  isBrowserAuthReady,
  subscribeBrowserAuthFull,
} from '@/lib/auth/browser-auth'

type AuthContextValue = {
  user: User | null
  session: Session | null
  ready: boolean
  loading: boolean
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  session: null,
  ready: false,
  loading: true,
})

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => getBrowserAuthUser())
  const [session, setSession] = useState<Session | null>(() => getBrowserAuthSession())
  const [ready, setReady] = useState(() => isBrowserAuthReady())

  useEffect(() => {
    return subscribeBrowserAuthFull((snap) => {
      setUser(snap.user)
      setSession(snap.session)
      setReady(true)
    })
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      session,
      ready,
      loading: !ready,
    }),
    [user, session, ready],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext)
}
