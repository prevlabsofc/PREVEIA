import type { Metadata } from 'next'
import { privateRobotsMetadata } from '@/lib/seo/private-metadata'

export const metadata: Metadata = {
  ...privateRobotsMetadata,
  title: 'Processos | Marple',
}

export default function ProcessosLayout({ children }: { children: React.ReactNode }) {
  return children
}
