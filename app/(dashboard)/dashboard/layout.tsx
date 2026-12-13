import type { Metadata } from 'next'
import { privateRobotsMetadata } from '@/lib/seo/private-metadata'

export const metadata: Metadata = {
  ...privateRobotsMetadata,
  title: 'Início | Marple',
}

export default function DashboardHomeLayout({ children }: { children: React.ReactNode }) {
  return children
}
