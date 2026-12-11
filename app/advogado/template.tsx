import { PageTransition } from '@/components/motion/PageTransition'

export default function AdvogadoTemplate({ children }: { children: React.ReactNode }) {
  return <PageTransition>{children}</PageTransition>
}
