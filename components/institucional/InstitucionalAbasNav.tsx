'use client'

import {
  BookOpen,
  FileText,
  Plus,
  ScrollText,
  Settings2,
  type LucideIcon,
} from 'lucide-react'
import type { AbaInstitucional } from '@/lib/institucional/tipos'
import type { SecaoInstitucional } from '@/lib/institucional/tipos'

export type AbaNavItem = {
  id: string
  label: string
  shortLabel?: string
  icon: LucideIcon
  /** Seção custom (aba +) */
  secaoId?: string
}

const ABAS_FIXAS: AbaNavItem[] = [
  { id: 'cadastro', label: 'Cadastro', shortLabel: 'Cadastro', icon: Settings2 },
  { id: 'docs', label: 'Docs rápidos', shortLabel: 'Docs', icon: FileText },
  { id: 'orientacoes', label: 'Orientações', shortLabel: 'Orientações', icon: BookOpen },
  { id: 'cartilhas', label: 'Cartilhas', shortLabel: 'Cartilhas', icon: ScrollText },
  /** Seções personalizadas do escritório (não é “+ +”). */
  { id: 'mais', label: 'Seções', shortLabel: 'Seções', icon: Plus },
]

type Props = {
  activeId: string
  secoes?: SecaoInstitucional[]
  isLight?: boolean
  onSelect: (id: string) => void
}

export function InstitucionalAbasNav({
  activeId,
  secoes = [],
  isLight = false,
  onSelect,
}: Props) {
  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  const title = isLight ? '#1E1E1E' : '#fff'
  const track = isLight ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.04)'
  const border = isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.1)'

  const extras: AbaNavItem[] = secoes.map((s) => ({
    id: `secao:${s.id}`,
    label: s.nome,
    shortLabel: s.nome,
    icon: BookOpen,
    secaoId: s.id,
  }))

  const items = [...ABAS_FIXAS.slice(0, 4), ...extras, ABAS_FIXAS[4]]

  return (
    <div
      className="mb-5 flex items-center gap-1.5 overflow-x-auto scroll-smooth pb-1 -mx-1 px-1 overscroll-x-contain [scrollbar-width:thin]"
      role="tablist"
      aria-label="Seções do Institucional"
      style={{
        background: track,
        borderRadius: 14,
        border: `1px solid ${border}`,
        padding: '6px',
      }}
    >
      {items.map((item) => {
        const active = activeId === item.id
        const Icon = item.icon
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            aria-label={item.label}
            onClick={() => onSelect(item.id)}
            className="shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors snap-start"
            style={{
              background: active
                ? isLight
                  ? 'rgba(212,175,55,0.18)'
                  : 'rgba(212,175,55,0.22)'
                : 'transparent',
              color: active ? '#D4AF37' : muted,
              border: active ? '1px solid rgba(212,175,55,0.45)' : '1px solid transparent',
            }}
          >
            <Icon size={15} aria-hidden />
            <span className="hidden sm:inline" style={{ color: active ? title : muted }}>
              {item.label}
            </span>
            <span className="sm:hidden" style={{ color: active ? title : muted }}>
              {item.shortLabel || item.label}
            </span>
          </button>
        )
      })}
    </div>
  )
}

export function isAbaFixa(id: string): id is AbaInstitucional {
  return ['cadastro', 'docs', 'orientacoes', 'cartilhas', 'mais'].includes(id)
}
