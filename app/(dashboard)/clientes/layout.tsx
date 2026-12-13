import type { Metadata } from 'next'
import { privateRobotsMetadata } from '@/lib/seo/private-metadata'

export const metadata: Metadata = {
  ...privateRobotsMetadata,
  title: 'Clientes | Marple',
}

export default function ClientesLayout({ children }: { children: React.ReactNode }) {
  return children
}
