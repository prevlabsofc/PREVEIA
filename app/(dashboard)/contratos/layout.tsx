import type { Metadata } from 'next'
import { privateRobotsMetadata } from '@/lib/seo/private-metadata'

export const metadata: Metadata = {
  ...privateRobotsMetadata,
  title: 'Contratos | Marple',
}

export default function ContratosLayout({ children }: { children: React.ReactNode }) {
  return children
}
