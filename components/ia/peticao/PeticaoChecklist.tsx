'use client'

import { Check } from 'lucide-react'
import type { ChecklistItem, PeticaoChatStepId } from '@/lib/agentes/peticao-chat-fluxo'

export function PeticaoChecklist({
  items,
  current,
  doneIds,
  isLight,
}: {
  items: ChecklistItem[]
  current: PeticaoChatStepId | null
  doneIds: Set<string>
  isLight: boolean
}) {
  if (!items.length) return null

  return (
    <div
      className="sticky top-0 z-10 mb-4 -mx-1 px-1 py-2 backdrop-blur-md"
      style={{
        background: isLight ? 'rgba(255,255,255,0.88)' : 'rgba(18,16,12,0.88)',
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
