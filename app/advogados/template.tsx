import { PageTransition } from '@/components/motion/PageTransition'

export default function AdvogadosTemplate({ children }: { children: React.ReactNode }) {
  return <PageTransition>{children}</PageTransition>
}
