'use client'

import { CheckSquare, Square, Plus, Trash2, GripVertical } from 'lucide-react'
import {
  formatarDataHoraCurta,
  novoChecklistItem,
  progressoChecklist,
  type TaskChecklistItem,
} from '@/lib/tasks'

export function TarefaChecklist({
  items,
  onChange,
  isLight,
  readOnly = false,
  allowReorder = false,
  showMeta = true,
  /** Só barra "feitos/total" — para cartão do kanban. */
  compact = false,
}: {
  items: TaskChecklistItem[]
  onChange: (next: TaskChecklistItem[]) => void
  isLight: boolean
  readOnly?: boolean
  allowReorder?: boolean
  /** Mostra quem marcou e quando. */
  showMeta?: boolean
  compact?: boolean
}) {
  const { feitos, total, pct } = progressoChecklist(items)
  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  const text = isLight ? '#1E1E1E' : '#fff'

  if (compact) {
    if (total === 0) return null
    return (
      <div className="mt-2">
        <div className="flex items-center justify-between mb-1">
          <span className="text-[10px] font-semibold tabular-nums" style={{ color: muted }}>
            {feitos}/{total}
          </span>
          <span className="text-[10px] tabular-nums" style={{ color: '#D4AF37' }}>
            {pct}%
          </span>
        </div>
        <div
          className="w-full h-1.5 rounded-full"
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
      </div>
    )
  }

  function toggle(id: string) {
    if (readOnly) return
    onChange(
      items.map((i) => {
        if (i.id !== id) return i
        const feito = !i.feito
        return {
          ...i,
          feito,
          ...(feito
            ? {}
            : { feito_por: null, feito_por_nome: null, feito_em: null }),
        }
      }),
    )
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

  function move(from: number, to: number) {
    if (readOnly || !allowReorder) return
    if (to < 0 || to >= items.length) return
    const next = [...items]
    const [item] = next.splice(from, 1)
    next.splice(to, 0, item)
    onChange(next)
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
        {items.map((item, idx) => (
          <li key={item.id} className="flex items-start gap-2 group">
            {allowReorder && !readOnly && (
              <div className="flex flex-col gap-0.5 mt-0.5 shrink-0">
                <button
                  type="button"
                  className="tarefa-checklist-icon-btn"
                  aria-label="Mover para cima"
                  disabled={idx === 0}
                  onClick={() => move(idx, idx - 1)}
                  style={{ color: muted, opacity: idx === 0 ? 0.3 : 1 }}
                >
                  <GripVertical size={12} />
                </button>
              </div>
            )}
            <button
              type="button"
              role="checkbox"
              aria-checked={item.feito}
              onClick={() => toggle(item.id)}
              disabled={readOnly}
              className="mt-0.5 shrink-0 tarefa-checklist-icon-btn"
              aria-label={item.feito ? 'Desmarcar' : 'Marcar'}
            >
              {item.feito ? (
                <CheckSquare size={14} color="#22C55E" />
              ) : (
                <Square size={14} color={muted} />
              )}
            </button>
            <div className="min-w-0 flex-1">
              <span
                className="text-xs leading-snug block"
                style={{
                  color: item.feito ? muted : text,
                  textDecoration: item.feito ? 'line-through' : 'none',
                }}
              >
                {item.texto}
              </span>
              {showMeta && item.feito && (item.feito_por_nome || item.feito_em) && (
                <span className="text-[10px] block mt-0.5" style={{ color: muted }}>
                  {item.feito_por_nome || 'Alguém'}
                  {item.feito_em
                    ? ` · ${formatarDataHoraCurta(item.feito_em) || item.feito_em}`
                    : ''}
                </span>
              )}
            </div>
            {!readOnly && (
              <button
                type="button"
                onClick={() => remove(item.id)}
                className="opacity-0 group-hover:opacity-100 transition-opacity tarefa-checklist-icon-btn"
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
          className="mt-1.5 flex items-center gap-1 text-[11px] font-medium tarefa-checklist-add-btn"
          style={{ color: '#D4AF37' }}
        >
          <Plus size={12} /> Item
        </button>
      )}
    </div>
  )
}
