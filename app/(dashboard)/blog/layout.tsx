import type { Metadata } from 'next'
import { privateRobotsMetadata } from '@/lib/seo/private-metadata'

export const metadata: Metadata = {
  ...privateRobotsMetadata,
  title: 'Blog',
}

export default function BlogLayout({ children }: { children: React.ReactNode }) {
  return children
}
