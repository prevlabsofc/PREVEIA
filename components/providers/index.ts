export { AuthProvider, useAuth } from '@/components/providers/AuthProvider'
export {
  ProfileProvider,
  useProfile,
  useLawyerProfile,
  useLawyerProfileOptional,
  useLawyerOabs,
  useLawyerOabsOptional,
} from '@/components/providers/ProfileProvider'
export {
  OfficeProvider,
  useOffice,
  useOfficeScope,
  useOfficeScopeOptional,
} from '@/components/providers/OfficeProvider'
export { QueryProvider } from '@/components/providers/QueryProvider'
// PostHogProvider / AnalyticsIdentity: importar direto dos arquivos
// (não pelo barrel) para evitar TDZ no layout raiz.
