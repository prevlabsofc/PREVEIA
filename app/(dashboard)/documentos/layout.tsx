import type { Metadata } from 'next'
import { privateRobotsMetadata } from '@/lib/seo/private-metadata'

export const metadata: Metadata = {
  ...privateRobotsMetadata,
  title: 'Documentos | Marple',
}

export default function DocumentosLayout({ children }: { children: React.ReactNode }) {
  return children
}
