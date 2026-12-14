import type { Metadata } from 'next'
import { privateRobotsMetadata } from '@/lib/seo/private-metadata'

export const metadata: Metadata = {
  ...privateRobotsMetadata,
  title: 'Contratos',
}

export default function ContratosLayout({ children }: { children: React.ReactNode }) {
  return children
}
