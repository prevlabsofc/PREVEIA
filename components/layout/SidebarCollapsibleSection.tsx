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
  children: React.ReactNode
}

export function SidebarCollapsibleSection({
  title,
  sidebarCollapsed,
  open,
  onToggle,
  isLight,
  showDivider,
  children,
}: Props) {
  return (
    <div className="mb-3">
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
          className="flex w-full items-center justify-between gap-2 px-3 mb-2 text-left"
          onClick={onToggle}
          aria-expanded={open}
        >
          <span
            className="text-[9px] font-bold tracking-[0.2em]"
            style={{ color: '#555' }}
          >
            {title}
          </span>
          <ChevronDown
            size={14}
            className="flex-shrink-0 transition-transform duration-200"
            style={{
              color: '#666',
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