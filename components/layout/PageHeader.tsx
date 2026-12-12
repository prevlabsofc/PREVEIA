'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { MoreHorizontal } from 'lucide-react'
import { BackButton } from '@/components/BackButton'
import { useEscapeKey } from '@/lib/use-escape-key'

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
  /** Ações secundárias → menu ⋯ no mobile; inline no desktop. */
  secondaryActions?: PageHeaderSecondaryAction[]
  /** Fallback legado: renderizado como bloco de ações (desktop e mobile se sem primary). */
  actions?: ReactNode
  isApp?: boolean
  isLight?: boolean
}

/**
 * Cabeçalho padrão das páginas do dashboard.
 * Mobile: L1 ← + título · L2 subtítulo full-width · L3 ações.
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
}: Props) {
  const showHeader = Boolean(title) || !hideBack || Boolean(actions) || Boolean(primaryAction) || secondaryActions.length > 0
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)

  useEscapeKey(menuOpen, () => setMenuOpen(false))

  useEffect(() => {
    if (!menuOpen) return
    const onDoc = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [menuOpen])

  if (!showHeader) return null

  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  const titleColor = isLight ? '#1E1E1E' : '#fff'
  const menuBg = isLight ? '#FFFFFF' : '#141410'
  const menuBorder = isLight ? '1px solid #EDEDED' : '1px solid rgba(212,175,55,0.2)'

  const hasStructuredActions = Boolean(primaryAction) || secondaryActions.length > 0

  return (
    <header className={isApp ? 'mb-2 flex-shrink-0' : 'mb-4'}>
      {/* Linha 1: voltar + título + ⋯ (mobile) */}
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
            className="flex-1 min-w-0 text-xl md:text-3xl font-black leading-tight truncate md:overflow-visible md:whitespace-normal"
            style={{ color: titleColor }}
            title={typeof title === 'string' ? title : undefined}
          >
            {title}
          </h1>
        )}

        {/* Menu ⋯ — só mobile, ao lado do título */}
        {secondaryActions.length > 0 && (
          <div className="relative flex-shrink-0 md:hidden" ref={menuRef}>
            <button
              type="button"
              aria-label="Mais ações"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
              className="w-10 h-10 rounded-xl flex items-center justify-center"
              style={{
                color: muted,
                background: isLight ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)',
              }}
            >
              <MoreHorizontal size={18} />
            </button>
            {menuOpen && (
              <div
                className="absolute right-0 top-full mt-1.5 z-40 min-w-[200px] rounded-xl p-1.5 shadow-lg"
                style={{ background: menuBg, border: menuBorder }}
                role="menu"
              >
                {secondaryActions.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    role="menuitem"
                    data-tour={a.tour}
                    disabled={a.disabled}
                    onClick={() => {
                      setMenuOpen(false)
                      a.onClick()
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm text-left transition-colors hover:bg-[rgba(212,175,55,0.1)] disabled:opacity-50"
                    style={{ color: isLight ? '#1E1E1E' : '#ddd' }}
                  >
                    {a.icon}
                    {a.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Desktop: ações na mesma linha à direita */}
        {hasStructuredActions && (
          <div className="hidden md:flex flex-shrink-0 items-center gap-2 ml-auto">
            {secondaryActions.map((a) => (
              <button
                key={a.id}
                type="button"
                data-tour={a.tour}
                disabled={a.disabled}
                onClick={a.onClick}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all hover:bg-white/5 disabled:opacity-50"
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

      {/* Linha 2: subtítulo full width */}
      {subtitle ? (
        <p className="text-sm mt-1.5 w-full" style={{ color: muted, fontSize: 14 }}>
          {subtitle}
        </p>
      ) : null}

      {/* Linha 3: ações no mobile */}
      {(hasStructuredActions || actions) && (
        <div className="md:hidden mt-3 flex flex-col gap-2">
          {primaryAction ? (
            <div className="w-full [&_button]:w-full [&_a]:w-full [&_button]:justify-center">{primaryAction}</div>
          ) : null}
          {!hasStructuredActions && actions ? (
            <div className="flex flex-col gap-2 w-full [&_button]:w-full">{actions}</div>
          ) : null}
        </div>
      )}
    </header>
  )
}
