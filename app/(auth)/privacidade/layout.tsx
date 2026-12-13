import type { Metadata } from 'next'
import { metadataFromRoute } from '@/lib/seo/page-metadata'
import { requirePublicRoute } from '@/lib/seo/site'

export const metadata: Metadata = metadataFromRoute(requirePublicRoute('/privacidade'))

export default function PrivacidadeLayout({ children }: { children: React.ReactNode }) {
  return children
}
