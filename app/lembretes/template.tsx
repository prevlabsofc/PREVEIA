import { PageTransition } from '@/components/motion/PageTransition'

export default function LembretesTemplate({ children }: { children: React.ReactNode }) {
  return <PageTransition>{children}</PageTransition>
}
