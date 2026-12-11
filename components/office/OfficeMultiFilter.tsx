'use client'

import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, Filter } from 'lucide-react'
import {
  PERSONAL_OFFICE_ID,
  PERSONAL_OFFICE_LABEL,
  type AccessibleOffice,
} from '@/lib/office-scope'

type Props = {
  accessible: AccessibleOffice[]
  /** IDs selecionados; vazio = todos. Inclui PERSONAL_OFFICE_ID para espaço pessoal. */
  selectedIds: string[]
  onChange: (ids: string[]) => void
  includePersonal?: boolean
  isLight?: boolean
}

export function OfficeMultiFilter({
  accessible,
  selectedIds,
  onChange,
  includePersonal = true,
  isLight = false,
}: Props) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  const options: { id: string; nome: string }[] = [
    ...accessible.map((o) => ({ id: o.id, nome: o.nome || 'Escritório' })),
  ]
  if (includePersonal) {
    options.push({ id: PERSONAL_OFFICE_ID, nome: PERSONAL_OFFICE_LABEL })
  }

  if (options.length <= 1) return null

  const allSelected = selectedIds.length === 0
  const label = allSelected
    ? 'Todos os escritórios'
    : selectedIds.length === 1
      ? options.find((o) => o.id === selectedIds[0])?.nome || '1 escritório'
      : `${selectedIds.length} escritórios`

  function toggle(id: string) {
    if (allSelected) {
      onChange([id])
      return
    }
    if (selectedIds.includes(id)) {
      const next = selectedIds.filter((x) => x !== id)
      onChange(next.length === options.length ? [] : next)
    } else {
      const next = [...selectedIds, id]
      onChange(next.length === options.length ? [] : next)
    }
  }

  const text = isLight ? '#18213A' : '#fff'
  const muted = isLight ? '#6B6457' : '#999'

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium"
        style={{
          background: isLight ? '#F5F5F5' : 'rgba(255,255,255,0.04)',
          border: isLight ? '1px solid #E8E8E8' : '1px solid rgba(212,175,55,0.2)',
          color: text,
        }}
      >
        <Filter size={13} color="#D4AF37" />
        <span className="truncate max-w-[140px]">{label}</span>
        <ChevronDown size={13} style={{ color: muted }} />
      </button>
      {open && (
        <div
          className="absolute left-0 top-full mt-2 z-40 min-w-[220px] max-h-64 overflow-auto rounded-2xl py-2 shadow-xl"
          style={{
            background: isLight ? '#FFFFFF' : 'rgba(24,22,16,0.98)',
            border: isLight ? '1px solid #EDEDED' : '1px solid rgba(212,175,55,0.25)',
          }}
        >
          <button
            type="button"
            className="w-full flex items-center gap-2 px-3 py-2 text-left text-sm"
            style={{ color: text }}
            onClick={() => {
              onChange([])
              setOpen(false)
            }}
          >
            <span className="flex-1">Todos</span>
            {allSelected && <Check size={14} color="#D4AF37" />}
          </button>
          {options.map((o) => {
            const active = allSelected || selectedIds.includes(o.id)
            return (
              <button
                key={o.id}
                type="button"
                className="w-full flex items-center gap-2 px-3 py-2 text-left text-sm"
                style={{
                  color: text,
                  background:
                    !allSelected && selectedIds.includes(o.id)
                      ? isLight
                        ? '#FFF8E7'
                        : 'rgba(212,175,55,0.1)'
                      : 'transparent',
                }}
                onClick={() => toggle(o.id)}
              >
                <span className="flex-1 truncate">{o.nome}</span>
                {active && !allSelected && <Check size={14} color="#D4AF37" />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
