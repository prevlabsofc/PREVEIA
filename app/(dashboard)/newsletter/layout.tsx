import type { Metadata } from 'next'
import { privateRobotsMetadata } from '@/lib/seo/private-metadata'

export const metadata: Metadata = {
  ...privateRobotsMetadata,
  title: 'Newsletter',
}

export default function NewsletterLayout({ children }: { children: React.ReactNode }) {
  return children
}
