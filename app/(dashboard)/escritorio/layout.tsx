import type { Metadata } from 'next'
import { privateRobotsMetadata } from '@/lib/seo/private-metadata'

export const metadata: Metadata = {
  ...privateRobotsMetadata,
  title: 'Escritório',
}

export default function EscritorioLayout({ children }: { children: React.ReactNode }) {
  return children
}
