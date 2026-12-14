/**
 * Contexto de perfil isolado — evita ciclo TDZ entre OfficeProvider e
 * ProfileProvider (e quem importa os dois, ex.: AnalyticsIdentity).
 */

import { createContext } from 'react'
import type { SessionLawyer } from '@/lib/perfil/session-lawyer-select'
import type { LawyerOab } from '@/lib/lawyer-oabs'

export type ProfileContextValue = {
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

export const ProfileContext = createContext<ProfileContextValue | null>(null)

export const EMPTY_PROFILE: ProfileContextValue = {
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
