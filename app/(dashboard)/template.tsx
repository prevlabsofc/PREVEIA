import { DashboardPageShell } from '@/components/layout/DashboardPageShell'

/**
 * Remonta a cada navegação no dashboard — anima só o conteúdo
 * (sidebar/topnav ficam no layout). Sem fade para opacity 0.
 * Altura full em /chat, /ia e subrotas (via DashboardPageShell).
 */
export default function DashboardTemplate({ children }: { children: React.ReactNode }) {
  return <DashboardPageShell>{children}</DashboardPageShell>
}
