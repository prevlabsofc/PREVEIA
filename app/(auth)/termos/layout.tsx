import type { Metadata } from 'next'
import { metadataFromRoute } from '@/lib/seo/page-metadata'
import { requirePublicRoute } from '@/lib/seo/site'

export const metadata: Metadata = metadataFromRoute(requirePublicRoute('/termos'))

export default function TermosLayout({ children }: { children: React.ReactNode }) {
  return children
}
