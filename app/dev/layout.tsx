import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { privateRobotsMetadata } from '@/lib/seo/private-metadata'

/** Bloqueia /dev/* em produção no Server Component (antes do client bundle). */
export const metadata: Metadata = privateRobotsMetadata

export default function DevLayout({ children }: { children: React.ReactNode }) {
  if (process.env.NODE_ENV === 'production') notFound()
  return children
}
