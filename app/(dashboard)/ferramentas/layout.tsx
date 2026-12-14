import type { Metadata } from 'next'
import { privateRobotsMetadata } from '@/lib/seo/private-metadata'

export const metadata: Metadata = {
  ...privateRobotsMetadata,
  title: 'Ferramentas',
}

export default function FerramentasLayout({ children }: { children: React.ReactNode }) {
  return children
}
