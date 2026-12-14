import type { Metadata } from 'next'
import { privateRobotsMetadata } from '@/lib/seo/private-metadata'

export const metadata: Metadata = {
  ...privateRobotsMetadata,
  title: 'Chat Interno',
}

export default function ChatLayout({ children }: { children: React.ReactNode }) {
  return children
}
