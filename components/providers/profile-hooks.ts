/**
 * Hooks de perfil sem importar ProfileProvider (quebra ciclo com OfficeProvider).
 */

import { useContext, useMemo } from 'react'
import {
  EMPTY_PROFILE,
  ProfileContext,
  type ProfileContextValue,
} from '@/components/providers/profile-context'
import type { LawyerOab } from '@/lib/lawyer-oabs'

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
