import { PageTransition } from '@/components/motion/PageTransition'

export default function DocumentoTemplate({ children }: { children: React.ReactNode }) {
  return <PageTransition>{children}</PageTransition>
}
