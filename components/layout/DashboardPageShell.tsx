'use client'

import { usePathname } from 'next/navigation'
import { PageTransition } from '@/components/motion/PageTransition'

/** Rotas app (altura = main): precisam propagar flex até o painel. */
const FILL_HEIGHT_PATHS = new Set(['/chat', '/ia'])

/**
 * Wrapper do template do dashboard.
 * Em /chat e /ia: flex-1/min-h-0 para a cadeia de altura chegar ao painel.
 * Nas demais: min-h-full preenche a área visível do main (evita faixa preta),
 * sem forçar altura cheia/overflow hidden como nas rotas app.
 */
export function DashboardPageShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const fillHeight = FILL_HEIGHT_PATHS.has(pathname)

  return (
    <div
      className={
        fillHeight
          ? 'flex flex-col flex-1 min-h-0 h-full max-h-full self-stretch'
          : 'min-h-full flex-1 w-full self-stretch'
      }
      style={{ background: 'var(--bg-primary)' }}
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
