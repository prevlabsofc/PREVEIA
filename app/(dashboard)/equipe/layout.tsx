import type { Metadata } from 'next'
import { privateRobotsMetadata } from '@/lib/seo/private-metadata'

export const metadata: Metadata = {
  ...privateRobotsMetadata,
  title: 'Minha Equipe',
}

export default function EquipeLayout({ children }: { children: React.ReactNode }) {
  return children
}
