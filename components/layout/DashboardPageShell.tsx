'use client'

import { usePathname } from 'next/navigation'
import { PageTransition } from '@/components/motion/PageTransition'

/** Chat interno e Marple IA (inclui /ia/c/[id] e /chat/...) — propaga altura até o painel. */
function isFillHeightPath(pathname: string): boolean {
  return (
    pathname === '/chat' ||
    pathname.startsWith('/chat/') ||
    pathname === '/ia' ||
    pathname.startsWith('/ia/')
  )
}

/**
 * Wrapper do template do dashboard.
 * Em /chat e /ia (e subrotas): flex-1/min-h-0 para a cadeia de altura chegar ao painel.
 * Nas demais: min-h-full preenche a área visível do main (evita faixa preta),
 * sem forçar altura cheia/overflow hidden como nas rotas app.
 */
export function DashboardPageShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || ''
  const fillHeight = isFillHeightPath(pathname)

  return (
    <div
      className={
        fillHeight
          ? 'flex flex-col flex-1 min-h-0 h-full max-h-full self-stretch overflow-hidden'
          : 'min-h-full flex-1 w-full self-stretch'
      }
      style={{ background: 'var(--bg-primary)' }}
    >
      <PageTransition
        className={
          fillHeight
            ? 'flex flex-col flex-1 min-h-0 h-full max-h-full overflow-hidden'
            : undefined
        }
      >
        {children}
      </PageTransition>
    </div>
  )
}
