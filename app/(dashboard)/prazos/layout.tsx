import type { Metadata } from 'next'
import { privateRobotsMetadata } from '@/lib/seo/private-metadata'

export const metadata: Metadata = {
  ...privateRobotsMetadata,
  title: 'Prazos | Marple',
}

export default function PrazosLayout({ children }: { children: React.ReactNode }) {
  return children
}
