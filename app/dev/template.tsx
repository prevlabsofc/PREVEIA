import { PageTransition } from '@/components/motion/PageTransition'

export default function DevTemplate({ children }: { children: React.ReactNode }) {
  return <PageTransition>{children}</PageTransition>
}