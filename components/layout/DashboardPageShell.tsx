'use client'

import { usePathname } from 'next/navigation'
import { PageTransition } from '@/components/motion/PageTransition'

/** Rotas app (altura = main): precisam propagar flex até o painel. */
const FILL_HEIGHT_PATHS = new Set(['/chat', '/ia'])

/**
 * Wrapper do template do dashboard.
 * Em /chat e /ia: flex-1/min-h-0 para a cadeia de altura chegar ao painel.
 * Nas demais rotas: preserva minHeight 40vh (sem forçar fill).
 */
export function DashboardPageShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const fillHeight = FILL_HEIGHT_PATHS.has(pathname)

  return (
    <div
      className={
        fillHeight
          ? 'flex flex-col flex-1 min-h-0 h-full max-h-full self-stretch'
          : undefined
      }
      style={{
        background: 'var(--bg-primary)',
        ...(fillHeight ? {} : { minHeight: '40vh' }),
      }}
    >
      <PageTransition
        className={
          fillHeight
            ? 'flex flex-col flex-1 min-h-0 h-full max-h-full'
            : undefined
        }
      >
        {children}
      </PageTransition>
    </div>
  )
}
