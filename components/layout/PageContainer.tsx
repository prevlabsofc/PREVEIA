'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { BackButton } from '@/components/BackButton'

type Props = {
  children: ReactNode
  /** Título na mesma linha do Voltar (à esquerda). */
  title?: ReactNode
  subtitle?: ReactNode
  /** Ações à direita do cabeçalho (botões, etc.). */
  actions?: ReactNode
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
 * - Voltar na mesma linha do título
 */
export function PageContainer({
  children,
  title,
  subtitle,
  actions,
  fullHeight = false,
  variant = 'default',
  hideBack = false,
  backFallback,
  className = '',
  contentClassName = '',
}: Props) {
  const isApp = fullHeight || variant === 'app'
  const showHeader = Boolean(title) || !hideBack || Boolean(actions)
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
          ? 'flex flex-col h-[calc(100dvh-var(--marple-header-offset,7.5rem))] min-h-0 overflow-hidden pt-2 pb-2'
          : 'pt-2 pb-6',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {showHeader && (
        <div
          className={[
            'flex items-start justify-between gap-3',
            isApp ? 'mb-2 flex-shrink-0' : 'mb-4',
          ].join(' ')}
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-3 min-w-0">
              {!hideBack && (
                <BackButton
                  fallbackHref={backFallback}
                  className="flex-shrink-0 !gap-1.5 text-[13px]"
                />
              )}
              {title != null && (
                <h1
                  className="text-2xl md:text-3xl font-black min-w-0 truncate leading-tight"
                  style={{ color: isLight ? '#1E1E1E' : '#fff' }}
                >
                  {title}
                </h1>
              )}
            </div>
            {subtitle ? (
              <p
                className="text-sm mt-1"
                style={{
                  color: isLight ? '#5E5E5E' : '#9ca3af',
                  marginLeft: hideBack ? 0 : '4.75rem',
                }}
              >
                {subtitle}
              </p>
            ) : null}
          </div>
          {actions ? <div className="flex-shrink-0 flex items-center gap-2">{actions}</div> : null}
        </div>
      )}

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
