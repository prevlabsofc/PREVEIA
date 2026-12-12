'use client'

import type { ChatAtalho } from '@/lib/chat-atalhos'
import { ChatAtalhoIconeView } from '@/components/ia/ChatAtalhoIcone'

type Props = {
  atalhos: ChatAtalho[]
  ativoIdx: number
  isLight?: boolean
  onEscolher: (a: ChatAtalho) => void
}

export function ChatSlashMenu({
  atalhos,
  ativoIdx,
  isLight = false,
  onEscolher,
}: Props) {
  if (!atalhos.length) return null

  return (
    <div
      role="listbox"
      aria-label="Atalhos do chat"
      className="absolute left-0 right-0 bottom-full mb-1 z-30 rounded-xl overflow-hidden shadow-lg max-h-64 overflow-y-auto"
      style={{
        background: isLight ? '#FFFFFF' : '#16181D',
        border: `1px solid ${isLight ? 'rgba(0,0,0,0.1)' : 'rgba(255,255,255,0.1)'}`,
      }}
    >
      {atalhos.map((a, i) => (
        <button
          key={a.id}
          type="button"
          role="option"
          aria-selected={i === ativoIdx}
          className="w-full flex items-start gap-3 px-3 py-2.5 text-left transition-colors"
          style={{
            background:
              i === ativoIdx
                ? isLight
                  ? 'rgba(212,175,55,0.12)'
                  : 'rgba(212,175,55,0.15)'
                : 'transparent',
            color: isLight ? '#18213A' : '#F5F0E6',
          }}
          onMouseDown={(e) => {
            e.preventDefault()
            onEscolher(a)
          }}
        >
          <span
            className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5"
            style={{
              background: isLight ? 'rgba(212,175,55,0.1)' : 'rgba(212,175,55,0.12)',
            }}
          >
            <ChatAtalhoIconeView id={a.icone} size={14} />
          </span>
          <span className="min-w-0">
            <span className="block text-[13px] font-semibold">{a.rotulo}</span>
            <span
              className="block text-[11px]"
              style={{ color: isLight ? '#6B6457' : '#9CA3AF' }}
            >
              {a.descricao}
            </span>
          </span>
        </button>
      ))}
    </div>
  )
}
