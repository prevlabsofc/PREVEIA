'use client'

import type { ReactNode } from 'react'

export type ScrollPillItem = {
  id: string
  label: string
  icon?: ReactNode
}

type Props = {
  items: ScrollPillItem[]
  value: string
  onChange: (id: string) => void
  isLight?: boolean
  className?: string
  'aria-label'?: string
}

/**
 * Abas/filtros em uma única linha com scroll horizontal (pills 36px / 14px).
 */
export function ScrollPills({
  items,
  value,
  onChange,
  isLight = false,
  className = '',
  'aria-label': ariaLabel = 'Filtros',
}: Props) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={[
        'flex gap-2 overflow-x-auto overscroll-x-contain flex-nowrap',
        'pb-0.5 -mx-1 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {items.map((item) => {
        const active = value === item.id
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full text-sm font-medium whitespace-nowrap flex-shrink-0 transition-colors"
            style={{
              background: active
                ? 'linear-gradient(135deg, rgba(212,175,55,0.22), rgba(212,175,55,0.08))'
                : isLight
                  ? 'rgba(0,0,0,0.03)'
                  : 'rgba(255,255,255,0.04)',
              color: active ? '#D4AF37' : isLight ? '#5E5E5E' : '#888',
              border: active
                ? '1px solid rgba(212,175,55,0.35)'
                : isLight
                  ? '1px solid rgba(0,0,0,0.06)'
                  : '1px solid rgba(255,255,255,0.08)',
            }}
          >
            {item.icon}
            {item.label}
          </button>
        )
      })}
    </div>
  )
}
