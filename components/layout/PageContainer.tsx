'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { PageHeader, type PageHeaderSecondaryAction } from '@/components/layout/PageHeader'

type Props = {
  children: ReactNode
  /** Título na mesma linha do Voltar (à esquerda). */
  title?: ReactNode
  subtitle?: ReactNode
  /** Ações à direita do cabeçalho (legado — preferir primaryAction/secondaryActions). */
  actions?: ReactNode
  primaryAction?: ReactNode
  secondaryActions?: PageHeaderSecondaryAction[]
  /**
   * Páginas de aplicativo (Chat, IA, quadro de Tarefas):
   * altura = viewport − topo; só o conteúdo interno rola.
   */
  fullHeight?: boolean
  /** Atalho semântico para `fullHeight`. */
  variant?: 'default' | 'app'
  hideBack?: boolean
  backFallback?: string
  className?: string
  contentClassName?: string
}

/**
 * Container padrão das páginas internas do dashboard.
 * - Largura total da área de conteúdo (borda do menu → borda direita)
 * - Padding lateral 24px
 * - Sem max-width que deixe faixa vazia à direita
 * - Cabeçalho via PageHeader (mobile: ← + título / subtítulo / ações)
 */
export function PageContainer({
  children,
  title,
  subtitle,
  actions,
  primaryAction,
  secondaryActions,
  fullHeight = false,
  variant = 'default',
  hideBack = false,
  backFallback,
  className = '',
  contentClassName = '',
}: Props) {
  const isApp = fullHeight || variant === 'app'
  const [isLight, setIsLight] = useState(false)

  // Não forçar flex-col se a página já pediu flex-row (evita colunas empilhadas).
  const hasExplicitDirection = /\bflex-(row|col)\b/.test(contentClassName)

  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const obs = new MutationObserver(check)
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => obs.disconnect()
  }, [])

  return (
    <div
      className={[
        'w-full max-w-none min-w-0',
        'px-4 md:px-6 marple-page-pad',
        isApp
          ? // Altura = área útil do main (viewport − header); max-h-full evita bloco “flutuando”
            'flex flex-col flex-1 min-h-0 max-h-full overflow-hidden pt-2 pb-2 md:pt-3'
          : 'pt-2 pb-6',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <PageHeader
        title={title}
        subtitle={subtitle}
        hideBack={hideBack}
        backFallback={backFallback}
        primaryAction={primaryAction}
        secondaryActions={secondaryActions}
        actions={actions}
        isApp={isApp}
        isLight={isLight}
      />

      <div
        className={[
          'min-w-0 w-full',
          isApp ? 'flex-1 min-h-0 overflow-hidden flex' : '',
          isApp && !hasExplicitDirection ? 'flex-col' : '',
          contentClassName,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {children}
      </div>
    </div>
  )
}
