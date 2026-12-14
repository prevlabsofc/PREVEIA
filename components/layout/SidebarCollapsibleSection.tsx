'use client'

import { ChevronDown } from 'lucide-react'

type Props = {
  sectionKey: string
  title: string
  sidebarCollapsed: boolean
  open: boolean
  onToggle: () => void
  isLight: boolean
  showDivider: boolean
  /** Grupo que contém a rota atual — destaca o título mesmo recolhido. */
  hasActive?: boolean
  children: React.ReactNode
}

export function SidebarCollapsibleSection({
  title,
  sidebarCollapsed,
  open,
  onToggle,
  isLight,
  showDivider,
  hasActive = false,
  children,
}: Props) {
  const titleColor = hasActive
    ? (isLight ? '#B8860B' : '#D4AF37')
    : '#555'
  const chevronColor = hasActive
    ? (isLight ? '#B8860B' : '#D4AF37')
    : '#666'

  return (
    <div
      className="mb-3"
      style={
        hasActive && sidebarCollapsed
          ? {
              boxShadow: isLight
                ? 'inset 2px 0 0 #B8860B'
                : 'inset 2px 0 0 #D4AF37',
            }
          : undefined
      }
    >
      {showDivider && (
        <div
          className="mx-2 mb-3"
          style={{
            height: 1,
            background: isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.06)',
          }}
          aria-hidden
        />
      )}
      {!sidebarCollapsed && (
        <button
          type="button"
          className="flex w-full items-center justify-between gap-2 px-3 mb-2 text-left rounded-lg"
          onClick={onToggle}
          aria-expanded={open}
          aria-current={hasActive ? 'true' : undefined}
          style={
            hasActive
              ? {
                  background: isLight ? 'rgba(184,134,11,0.08)' : 'rgba(212,175,55,0.1)',
                }
              : undefined
          }
        >
          <span
            className="text-[9px] font-bold tracking-[0.2em]"
            style={{ color: titleColor }}
          >
            {title}
          </span>
          <ChevronDown
            size={14}
            className="flex-shrink-0 transition-transform duration-200"
            style={{
              color: chevronColor,
              transform: open ? 'rotate(0deg)' : 'rotate(-90deg)',
            }}
            aria-hidden
          />
        </button>
      )}
      {(sidebarCollapsed || open) && children}
    </div>
  )
}