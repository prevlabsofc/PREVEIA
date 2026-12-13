import { PageTransition } from '@/components/motion/PageTransition'

/**
 * Remonta a cada navegação no dashboard — anima só o conteúdo
 * (sidebar/topnav ficam no layout). Sem fade para opacity 0.
 */
export default function DashboardTemplate({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ background: 'var(--bg-primary)', minHeight: '40vh' }}>
      <PageTransition>{children}</PageTransition>
    </div>
  )
}
