import type { Metadata } from 'next'
import { privateRobotsMetadata } from '@/lib/seo/private-metadata'

export const metadata: Metadata = {
  ...privateRobotsMetadata,
  title: 'Suporte',
}

export default function SuporteLayout({ children }: { children: React.ReactNode }) {
  return children
}
