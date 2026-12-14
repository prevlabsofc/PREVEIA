import type { Metadata } from 'next'
import { IaChatFrame } from '@/components/ia/IaChatFrame'

export const metadata: Metadata = {
  title: 'Marple IA',
  description: 'Chat com a Marple IA — dúvidas, petições e documentos.',
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
}

export default function IaLayout({ children }: { children: React.ReactNode }) {
  return <IaChatFrame>{children}</IaChatFrame>
}
