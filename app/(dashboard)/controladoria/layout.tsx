import type { Metadata } from 'next'
import { privateRobotsMetadata } from '@/lib/seo/private-metadata'

export const metadata: Metadata = {
  ...privateRobotsMetadata,
  title: 'Controladoria',
}

export default function ControladoriaLayout({ children }: { children: React.ReactNode }) {
  return children
}
