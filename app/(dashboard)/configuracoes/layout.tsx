import type { Metadata } from 'next'
import { privateRobotsMetadata } from '@/lib/seo/private-metadata'

export const metadata: Metadata = {
  ...privateRobotsMetadata,
  title: 'Configurações | Marple',
}

export default function ConfiguracoesLayout({ children }: { children: React.ReactNode }) {
  return children
}
