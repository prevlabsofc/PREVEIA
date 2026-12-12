/**
 * Compat: ProfileProvider unificado (perfil + OABs).
 * Preferir `@/components/providers/ProfileProvider` + useProfile().
 */
export {
  ProfileProvider as LawyerProfileProvider,
  useLawyerProfile,
  useLawyerProfileOptional,
  useProfile,
  SESSION_LAWYER_STALE_MS,
  SESSION_TTL_MS,
} from '@/components/providers/ProfileProvider'
