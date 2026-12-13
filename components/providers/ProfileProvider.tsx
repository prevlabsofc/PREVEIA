'use client'

/**
 * Perfil (lawyers) + OABs (lawyer_oabs) — 1× por sessão.
 * staleTime 5 min, sem refetchOnWindowFocus.
 * Revalida só com refresh() ou evento `marple:profile-updated`.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { User } from '@supabase/supabase-js'
import { createClientComponentClient } from '@/lib/supabase/client'
import { useAuth } from '@/components/providers/AuthProvider'
import { ensureLawyerProfileForOAuth } from '@/lib/auth/google-oauth'
import {
  SESSION_LAWYER_SELECT,
  SESSION_LAWYER_STALE_MS,
  type SessionLawyer,
} from '@/lib/perfil/session-lawyer-select'
import { fetchTutorialChatConcluido } from '@/lib/perfil/fetch-tutorial-chat'
import { PROFILE_UPDATED_EVENT } from '@/lib/perfil/profile-events'
import type { LawyerOab } from '@/lib/lawyer-oabs'
import {
  SESSION_CACHE_KEYS,
  SESSION_TTL_MS,
  sessionCacheInvalidate,
  sessionCacheSet,
} from '@/lib/session-cache'

const OAB_SELECT =
  'id, lawyer_id, numero, uf, tipo, is_principal, created_at'

const PROFILE_QUERY_KEY = 'session-profile' as const

type ProfileBundle = {
  profile: SessionLawyer | null
  oabs: LawyerOab[]
}

type ProfileContextValue = {
  profile: SessionLawyer | null
  /** Alias legado */
  lawyer: SessionLawyer | null
  oabs: LawyerOab[]
  loading: boolean
  ready: boolean
  error: Error | null
  refresh: () => Promise<void>
  /** Alias — force ignorado (sempre force via invalidate) */
  refreshLawyer: (force?: boolean) => Promise<SessionLawyer | null>
  refreshOabs: () => Promise<LawyerOab[]>
  patchLawyer: (patch: Partial<SessionLawyer>) => void
  invalidateLawyer: () => void
}

const ProfileContext = createContext<ProfileContextValue | null>(null)

function normalizar(raw: Record<string, unknown> | null): SessionLawyer | null {
  if (!raw?.id) return null
  return {
    ...(raw as SessionLawyer),
    id: String(raw.id),
    email: (raw.email as string) ?? null,
    name: (raw.name as string) ?? null,
  }
}

function devCount(table: string) {
  if (process.env.NODE_ENV === 'development') {
    // eslint-disable-next-line no-console
    console.count(`[profile] ${table}`)
  }
}

async function fetchProfileBundle(authUser: User): Promise<ProfileBundle> {
  const supabase = createClientComponentClient()
  const userId = authUser.id

  const { lawyer: ensured } = await ensureLawyerProfileForOAuth(supabase, authUser)
  devCount('lawyers')

  const base = normalizar(ensured ? (ensured as Record<string, unknown>) : null)
  if (base && authUser.email && authUser.email !== base.email) {
    void supabase.from('lawyers').update({ email: authUser.email }).eq('id', userId)
    base.email = authUser.email
  }
  if (base && (ensured as SessionLawyer)._needs_onboarding_atuacao) {
    base._needs_onboarding_atuacao = true
  }

  const { data: oabsData, error: oabsErr } = await supabase
    .from('lawyer_oabs')
    .select(OAB_SELECT)
    .eq('lawyer_id', userId)
    .order('is_principal', { ascending: false })
    .order('created_at', { ascending: true })
  devCount('lawyer_oabs')

  if (oabsErr) {
    console.warn('[profile] lawyer_oabs:', oabsErr.message)
  }
  const oabs = oabsErr ? [] : ((oabsData || []) as LawyerOab[])

  // Coluna opcional: nunca derruba o perfil.
  if (base) {
    const chatDone = await fetchTutorialChatConcluido(supabase, userId)
    if (chatDone !== null) {
      base.tutorial_chat_concluido = chatDone
    }
    sessionCacheSet(SESSION_CACHE_KEYS.perfil(userId), base)
  }

  return { profile: base, oabs }
}

export function ProfileProvider({ children }: { children: ReactNode }) {
  const { user, ready: authReady } = useAuth()
  const userId = user?.id ?? null
  const queryClient = useQueryClient()

  const query = useQuery({
    queryKey: [PROFILE_QUERY_KEY, userId],
    enabled: authReady && Boolean(userId) && Boolean(user),
    staleTime: SESSION_LAWYER_STALE_MS,
    gcTime: SESSION_LAWYER_STALE_MS * 2,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: 2,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
    queryFn: () => fetchProfileBundle(user!),
  })

  // Logout / troca de user
  useEffect(() => {
    if (!authReady) return
    if (!userId) {
      queryClient.setQueryData([PROFILE_QUERY_KEY, null], {
        profile: null,
        oabs: [],
      })
      sessionCacheInvalidate('perfil:')
    }
  }, [authReady, userId, queryClient])

  useEffect(() => {
    function onUpdated() {
      if (!userId) return
      sessionCacheInvalidate(SESSION_CACHE_KEYS.perfil(userId))
      void queryClient.invalidateQueries({ queryKey: [PROFILE_QUERY_KEY, userId] })
    }
    window.addEventListener(PROFILE_UPDATED_EVENT, onUpdated)
    return () => window.removeEventListener(PROFILE_UPDATED_EVENT, onUpdated)
  }, [userId, queryClient])

  const profile = query.data?.profile ?? null
  const oabs = query.data?.oabs ?? []
  const loading = !authReady || (Boolean(userId) && query.isLoading)
  const ready = authReady && (!userId || query.isFetched || query.isError)

  const refresh = useCallback(async () => {
    if (!userId) return
    sessionCacheInvalidate(SESSION_CACHE_KEYS.perfil(userId))
    await queryClient.invalidateQueries({ queryKey: [PROFILE_QUERY_KEY, userId] })
    await queryClient.refetchQueries({ queryKey: [PROFILE_QUERY_KEY, userId] })
  }, [userId, queryClient])

  const refreshLawyer = useCallback(
    async (_force?: boolean): Promise<SessionLawyer | null> => {
      await refresh()
      const data = queryClient.getQueryData<ProfileBundle>([PROFILE_QUERY_KEY, userId])
      return data?.profile ?? null
    },
    [refresh, queryClient, userId],
  )

  const refreshOabs = useCallback(async (): Promise<LawyerOab[]> => {
    await refresh()
    const data = queryClient.getQueryData<ProfileBundle>([PROFILE_QUERY_KEY, userId])
    return data?.oabs ?? []
  }, [refresh, queryClient, userId])

  const patchLawyer = useCallback(
    (patch: Partial<SessionLawyer>) => {
      if (!userId) return
      queryClient.setQueryData<ProfileBundle>([PROFILE_QUERY_KEY, userId], (prev) => {
        if (!prev?.profile) return prev ?? { profile: null, oabs: [] }
        const next = { ...prev.profile, ...patch }
        sessionCacheSet(SESSION_CACHE_KEYS.perfil(userId), next)
        return { ...prev, profile: next }
      })
    },
    [userId, queryClient],
  )

  const invalidateLawyer = useCallback(() => {
    if (userId) sessionCacheInvalidate(SESSION_CACHE_KEYS.perfil(userId))
    sessionCacheInvalidate('perfil:')
    void queryClient.invalidateQueries({ queryKey: [PROFILE_QUERY_KEY] })
  }, [userId, queryClient])

  const value = useMemo<ProfileContextValue>(
    () => ({
      profile,
      lawyer: profile,
      oabs,
      loading,
      ready,
      error: query.error instanceof Error ? query.error : null,
      refresh,
      refreshLawyer,
      refreshOabs,
      patchLawyer,
      invalidateLawyer,
    }),
    [
      profile,
      oabs,
      loading,
      ready,
      query.error,
      refresh,
      refreshLawyer,
      refreshOabs,
      patchLawyer,
      invalidateLawyer,
    ],
  )

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>
}

const EMPTY_PROFILE: ProfileContextValue = {
  profile: null,
  lawyer: null,
  oabs: [],
  loading: false,
  ready: false,
  error: null,
  refresh: async () => {},
  refreshLawyer: async () => null,
  refreshOabs: async () => [],
  patchLawyer: () => {},
  invalidateLawyer: () => {},
}

/** API canônica F0: { profile, oabs, loading, refresh } */
export function useProfile(): ProfileContextValue {
  return useContext(ProfileContext) ?? EMPTY_PROFILE
}

/** Alias legado */
export function useLawyerProfile(): ProfileContextValue {
  return useProfile()
}

export function useLawyerProfileOptional(): ProfileContextValue | null {
  return useContext(ProfileContext)
}

type OabsSlice = {
  oabs: LawyerOab[]
  loading: boolean
  refreshOabs: () => Promise<LawyerOab[]>
}

export function useLawyerOabs(): OabsSlice {
  const ctx = useProfile()
  return useMemo(
    () => ({
      oabs: ctx.oabs,
      loading: ctx.loading,
      refreshOabs: ctx.refreshOabs,
    }),
    [ctx.oabs, ctx.loading, ctx.refreshOabs],
  )
}

export function useLawyerOabsOptional(): OabsSlice | null {
  const ctx = useContext(ProfileContext)
  return useMemo(() => {
    if (!ctx) return null
    return {
      oabs: ctx.oabs,
      loading: ctx.loading,
      refreshOabs: ctx.refreshOabs,
    }
  }, [ctx])
}

/** Evita unused — SESSION_LAWYER_SELECT documenta o contrato. */
void SESSION_LAWYER_SELECT

export { SESSION_LAWYER_STALE_MS, SESSION_TTL_MS }
