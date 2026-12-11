'use client'

import { CheckSquare, Square, Plus, Trash2 } from 'lucide-react'
import {
  novoChecklistItem,
  progressoChecklist,
  type TaskChecklistItem,
} from '@/lib/tasks'

export function TarefaChecklist({
  items,
  onChange,
  isLight,
  readOnly = false,
}: {
  items: TaskChecklistItem[]
  onChange: (next: TaskChecklistItem[]) => void
  isLight: boolean
  readOnly?: boolean
}) {
  const { feitos, total, pct } = progressoChecklist(items)
  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  const text = isLight ? '#1E1E1E' : '#fff'

  function toggle(id: string) {
    if (readOnly) return
    onChange(items.map((i) => (i.id === id ? { ...i, feito: !i.feito } : i)))
  }

  function add() {
    if (readOnly) return
    const texto = window.prompt('Novo item do checklist')
    if (!texto?.trim()) return
    onChange([...items, novoChecklistItem(texto.trim())])
  }

  function remove(id: string) {
    if (readOnly) return
    onChange(items.filter((i) => i.id !== id))
  }

  if (total === 0 && readOnly) return null

  return (
    <div className="mt-2">
      {total > 0 && (
        <>
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] font-semibold" style={{ color: muted }}>
              Checklist {feitos}/{total}
            </span>
            <span className="text-[10px] tabular-nums" style={{ color: '#D4AF37' }}>
              {pct}%
            </span>
          </div>
          <div
            className="w-full h-1.5 rounded-full mb-2"
            style={{ background: isLight ? '#EDEDED' : 'rgba(255,255,255,0.08)' }}
          >
            <div
              className="h-full rounded-full transition-[width] duration-300"
              style={{
                width: `${pct}%`,
                background: 'linear-gradient(90deg, #D4AF37, #F0D060)',
              }}
            />
          </div>
        </>
      )}
      <ul className="space-y-1">
        {items.map((item) => (
          <li key={item.id} className="flex items-start gap-2 group">
            <button
              type="button"
              onClick={() => toggle(item.id)}
              disabled={readOnly}
              className="mt-0.5 shrink-0"
              aria-label={item.feito ? 'Desmarcar' : 'Marcar'}
            >
              {item.feito ? (
                <CheckSquare size={14} color="#22C55E" />
              ) : (
                <Square size={14} color={muted} />
              )}
            </button>
            <span
              className="text-xs flex-1 leading-snug"
              style={{
                color: item.feito ? muted : text,
                textDecoration: item.feito ? 'line-through' : 'none',
              }}
            >
              {item.texto}
            </span>
            {!readOnly && (
              <button
                type="button"
                onClick={() => remove(item.id)}
                className="opacity-0 group-hover:opacity-100 transition-opacity"
                aria-label="Remover item"
              >
                <Trash2 size={12} color="#EF4444" />
              </button>
            )}
          </li>
        ))}
      </ul>
      {!readOnly && (
        <button
          type="button"
          onClick={add}
          className="mt-1.5 flex items-center gap-1 text-[11px] font-medium"
          style={{ color: '#D4AF37' }}
        >
          <Plus size={12} /> Item
        </button>
      )}
    </div>
  )
}
