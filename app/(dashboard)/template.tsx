import { PageTransition } from '@/components/motion/PageTransition'

/** Remonta a cada navegação no dashboard — anima só o conteúdo (sidebar/topnav ficam no layout). */
export default function DashboardTemplate({ children }: { children: React.ReactNode }) {
  return <PageTransition>{children}</PageTransition>
}
