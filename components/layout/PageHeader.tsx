'use client'

import type { ReactNode } from 'react'
import { BackButton } from '@/components/BackButton'

export type PageHeaderSecondaryAction = {
  id: string
  label: string
  onClick: () => void
  icon?: ReactNode
  disabled?: boolean
  /** Atributo estável para o tour guiado. */
  tour?: string
}

type Props = {
  title?: ReactNode
  subtitle?: ReactNode
  hideBack?: boolean
  backFallback?: string
  /** Ação primária (ex.: Novo Cliente) — no máximo 1 visível. */
  primaryAction?: ReactNode
  /** Ações secundárias → abaixo do título no mobile; à direita no desktop. */
  secondaryActions?: PageHeaderSecondaryAction[]
  /** Fallback legado: renderizado como bloco de ações (desktop e mobile se sem primary). */
  actions?: ReactNode
  isApp?: boolean
  isLight?: boolean
  /** Classes extras no h1 (ex.: título menor em listas densas). */
  titleClassName?: string
}

/**
 * Cabeçalho padrão das páginas do dashboard.
 * Mobile: L1 ← + título · L2 subtítulo · L3 ações abaixo do título.
 * Desktop: título + ações à direita.
 */
export function PageHeader({
  title,
  subtitle,
  hideBack = false,
  backFallback,
  primaryAction,
  secondaryActions = [],
  actions,
  isApp = false,
  isLight = false,
  titleClassName = '',
}: Props) {
  const showHeader =
    Boolean(title) ||
    !hideBack ||
    Boolean(actions) ||
    Boolean(primaryAction) ||
    secondaryActions.length > 0

  if (!showHeader) return null

  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  const titleColor = isLight ? '#1E1E1E' : '#fff'
  const hasStructuredActions = Boolean(primaryAction) || secondaryActions.length > 0

  return (
    <header className={isApp ? 'mb-2 flex-shrink-0' : 'mb-4'}>
      <div className="flex items-center gap-2 min-w-0">
        {!hideBack && (
          <BackButton
            fallbackHref={backFallback}
            iconOnly
            className="flex-shrink-0 !w-10 !h-10"
          />
        )}
        {title != null && (
          <h1
            className={[
              'flex-1 min-w-0 font-black leading-tight overflow-visible whitespace-normal',
              titleClassName || 'text-xl md:text-3xl',
            ]
              .filter(Boolean)
              .join(' ')}
            style={{ color: titleColor }}
            title={typeof title === 'string' ? title : undefined}
          >
            {title}
          </h1>
        )}

        {hasStructuredActions && (
          <div className="hidden md:flex flex-shrink-0 items-center gap-2 ml-auto">
            {secondaryActions.map((a) => (
              <button
                key={a.id}
                type="button"
                data-tour={a.tour}
                disabled={a.disabled}
                onClick={a.onClick}
                className="flex items-center gap-2 h-10 px-4 rounded-[var(--radius-md,12px)] text-sm font-medium transition-all hover:bg-white/5 disabled:opacity-50"
                style={{
                  border: isLight ? '1px solid #E0E0E0' : '1px solid rgba(255,255,255,0.1)',
                  color: isLight ? '#1E1E1E' : '#888',
                  background: isLight ? '#fff' : 'transparent',
                }}
              >
                {a.icon}
                {a.label}
              </button>
            ))}
            {primaryAction}
          </div>
        )}

        {!hasStructuredActions && actions ? (
          <div className="hidden md:flex flex-shrink-0 items-center gap-2 ml-auto">{actions}</div>
        ) : null}
      </div>

      {subtitle ? (
        <p className="text-sm mt-1.5 w-full" style={{ color: muted, fontSize: 14 }}>
          {subtitle}
        </p>
      ) : null}

      {(hasStructuredActions || actions) && (
        <div className="md:hidden mt-3 flex flex-col gap-2">
          {primaryAction ? (
            <div className="w-full [&_button]:w-full [&_a]:w-full [&_button]:justify-center">
              {primaryAction}
            </div>
          ) : null}
          {secondaryActions.length > 0 ? (
            <div className="flex flex-col gap-2 w-full">
              {secondaryActions.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  data-tour={a.tour}
                  disabled={a.disabled}
                  onClick={a.onClick}
                  className="w-full flex items-center justify-center gap-2 h-10 px-4 rounded-[var(--radius-md,12px)] text-sm font-medium disabled:opacity-50"
                  style={{
                    border: isLight ? '1px solid #E0E0E0' : '1px solid rgba(255,255,255,0.1)',
                    color: isLight ? '#1E1E1E' : '#888',
                    background: isLight ? '#fff' : 'transparent',
                  }}
                >
                  {a.icon}
                  {a.label}
                </button>
              ))}
            </div>
          ) : null}
          {!hasStructuredActions && actions ? (
            <div className="flex flex-col gap-2 w-full [&_button]:w-full">{actions}</div>
          ) : null}
        </div>
      )}
    </header>
  )
}
