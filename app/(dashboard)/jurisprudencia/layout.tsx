import type { Metadata } from 'next'
import { privateRobotsMetadata } from '@/lib/seo/private-metadata'

export const metadata: Metadata = {
  ...privateRobotsMetadata,
  title: 'Jurisprudência | Marple',
}

export default function JurisprudenciaLayout({ children }: { children: React.ReactNode }) {
  return children
}
