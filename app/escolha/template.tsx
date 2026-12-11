import { PageTransition } from '@/components/motion/PageTransition'

export default function EscolhaTemplate({ children }: { children: React.ReactNode }) {
  return <PageTransition>{children}</PageTransition>
}
