import type { Metadata } from 'next'
import { privateRobotsMetadata } from '@/lib/seo/private-metadata'

export const metadata: Metadata = {
  ...privateRobotsMetadata,
  title: 'Gerar peça',
}

export default function GerarPecaLayout({ children }: { children: React.ReactNode }) {
  return children
}
