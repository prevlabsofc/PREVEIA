import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Marple IA',
  description: 'Chat com a Marple IA — dúvidas, petições e documentos.',
}

export default function IaLayout({ children }: { children: React.ReactNode }) {
  return children
}
