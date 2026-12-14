import type { Metadata } from 'next'
import { privateRobotsMetadata } from '@/lib/seo/private-metadata'

export const metadata: Metadata = {
  ...privateRobotsMetadata,
  title: 'Assinatura',
}

export default function AssinaturaLayout({ children }: { children: React.ReactNode }) {
  return children
}
