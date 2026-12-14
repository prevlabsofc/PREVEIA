import type { Metadata } from 'next'
import { privateRobotsMetadata } from '@/lib/seo/private-metadata'

export const metadata: Metadata = {
  ...privateRobotsMetadata,
  title: 'Tarefas',
}

export default function TarefasLayout({ children }: { children: React.ReactNode }) {
  return children
}
