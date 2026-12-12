/**
 * Compat: OABs vêm do ProfileProvider.
 * Preferir useProfile().oabs / useLawyerOabs().
 */
export {
  useLawyerOabs,
  useLawyerOabsOptional,
} from '@/components/providers/ProfileProvider'

/** No-op: OABs já estão no ProfileProvider. */
export function LawyerOabsProvider({ children }: { children: React.ReactNode }) {
  return children
}
