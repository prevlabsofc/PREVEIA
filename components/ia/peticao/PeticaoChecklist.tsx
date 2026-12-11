'use client'

import { Check } from 'lucide-react'
import type { ChecklistItem, PeticaoChatStepId } from '@/lib/agentes/peticao-chat-fluxo'

export function PeticaoChecklist({
  items,
  current,
  doneIds,
  isLight,
  /** vertical = coluna direita (só done + atual + próximo) */
  variant = 'horizontal',
}: {
  items: ChecklistItem[]
  current: PeticaoChatStepId | null
  doneIds: Set<string>
  isLight: boolean
  variant?: 'horizontal' | 'vertical'
}) {
  if (!items.length) return null

  const currentIdx = current ? items.findIndex(i => i.id === current) : -1
  const nextItem =
    currentIdx >= 0 && currentIdx < items.length - 1 ? items[currentIdx + 1] : null

  const visible =
    variant === 'vertical'
      ? items.filter((item, i) => {
          const done = doneIds.has(item.id)
          const active = current === item.id
          const isNext = nextItem?.id === item.id
          // Concluídas + atual + só o próximo (não listar futuras além disso)
          return done || active || isNext
        })
      : items

  if (variant === 'vertical') {
    return (
      <div className="mb-3">
        <p className="text-[9px] font-bold tracking-widest mb-2 px-1" style={{ color: '#666' }}>
          PROGRESSO DA PETIÇÃO
        </p>
        <div className="flex flex-col gap-1">
          {visible.map((item) => {
            const done = doneIds.has(item.id) && current !== item.id
            const active = current === item.id
            const isNext = nextItem?.id === item.id && !active && !done
            return (
              <div
                key={item.id}
                className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[10px]"
                style={{
                  background: active
                    ? 'rgba(212,175,55,0.18)'
                    : done
                      ? 'rgba(34,197,94,0.08)'
                      : isLight
                        ? 'rgba(0,0,0,0.03)'
                        : 'rgba(255,255,255,0.03)',
                  border: active
                    ? '1px solid rgba(212,175,55,0.45)'
                    : done
                      ? '1px solid rgba(34,197,94,0.25)'
                      : '1px solid transparent',
                  color: active ? '#D4AF37' : done ? '#22C55E' : isLight ? '#777' : '#888',
                  fontWeight: active || done ? 700 : 500,
                  opacity: isNext ? 0.75 : 1,
                }}
                title={item.label}
              >
                {done ? (
                  <Check size={11} strokeWidth={3} className="flex-shrink-0" />
                ) : active ? (
                  <span
                    className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                    style={{ background: '#D4AF37' }}
                  />
                ) : (
                  <span className="w-1.5 h-1.5 rounded-full flex-shrink-0 opacity-40" style={{ background: 'currentColor' }} />
                )}
                <span className="truncate">{item.label}</span>
                {isNext ? (
                  <span className="ml-auto text-[8px] uppercase tracking-wide opacity-70">próximo</span>
                ) : null}
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  return (
    <div
      className="mb-4 -mx-1 px-1 py-2"
      style={{
        borderBottom: '1px solid rgba(212,175,55,0.2)',
      }}
    >
      <p className="text-[9px] font-bold tracking-widest mb-1.5 px-1" style={{ color: '#666' }}>
        PROGRESSO DA PETIÇÃO
      </p>
      <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
        {items.map((item, i) => {
          const done = doneIds.has(item.id)
          const active = current === item.id
          return (
            <div
              key={item.id}
              className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] whitespace-nowrap flex-shrink-0"
              style={{
                background: active
                  ? 'rgba(212,175,55,0.18)'
                  : done
                    ? 'rgba(34,197,94,0.1)'
                    : isLight
                      ? 'rgba(0,0,0,0.04)'
                      : 'rgba(255,255,255,0.04)',
                border: active
                  ? '1px solid rgba(212,175,55,0.45)'
                  : done
                    ? '1px solid rgba(34,197,94,0.3)'
                    : '1px solid transparent',
                color: active ? '#D4AF37' : done ? '#22C55E' : isLight ? '#777' : '#888',
                fontWeight: active || done ? 700 : 500,
              }}
              title={item.label}
            >
              {done ? <Check size={10} strokeWidth={3} /> : <span className="opacity-60">{i + 1}.</span>}
              <span>{item.label}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
