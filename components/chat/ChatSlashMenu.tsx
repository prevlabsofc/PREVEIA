'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ChatAtalho } from '@/lib/chat-atalhos'
import { ChatAtalhoIconeView } from '@/components/ia/ChatAtalhoIcone'

type Props = {
  atalhos: ChatAtalho[]
  ativoIdx: number
  isLight?: boolean
  onEscolher: (a: ChatAtalho) => void
  onFechar?: () => void
  /** Âncora (caixa do composer) — mesma largura e cantos. */
  anchorRef?: React.RefObject<HTMLElement | null>
}

const MAX_H = 320

/**
 * Menu de atalhos "/": abre acima se houver espaço, senão abaixo.
 * max-height 320px com rolagem; fecha no clique fora / Esc (via pai).
 */
export function ChatSlashMenu({
  atalhos,
  ativoIdx,
  isLight = false,
  onEscolher,
  onFechar,
  anchorRef,
}: Props) {
  const menuRef = useRef<HTMLDivElement | null>(null)
  const [placeAbove, setPlaceAbove] = useState(true)

  useLayoutEffect(() => {
    const el = menuRef.current
    const anchor = anchorRef?.current
    if (!el) return
    const rect = (anchor ?? el.parentElement)?.getBoundingClientRect()
    if (!rect) return
    const spaceAbove = rect.top
    const spaceBelow = window.innerHeight - rect.bottom
    const need = Math.min(MAX_H, el.scrollHeight || MAX_H) + 12
    setPlaceAbove(spaceAbove >= need || spaceAbove >= spaceBelow)
  }, [atalhos.length, anchorRef])

  useEffect(() => {
    if (!onFechar) return
    const onDoc = (e: MouseEvent | TouchEvent) => {
      const t = e.target as Node
      if (menuRef.current?.contains(t)) return
      if (anchorRef?.current?.contains(t)) return
      onFechar()
    }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('touchstart', onDoc, { passive: true })
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('touchstart', onDoc)
    }
  }, [onFechar, anchorRef])

  if (!atalhos.length) return null

  const border = isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.1)'
  const bg = isLight ? '#FFFFFF' : '#16181D'

  return (
    <div
      ref={menuRef}
      role="listbox"
      aria-label="Atalhos do chat"
      className={[
        'absolute left-0 right-0 z-30 overflow-hidden',
        placeAbove ? 'bottom-full mb-1.5' : 'top-full mt-1.5',
      ].join(' ')}
      style={{
        maxHeight: MAX_H,
        background: bg,
        border: `1px solid ${border}`,
        borderRadius: 'var(--radius-composer, 28px)',
        boxShadow: isLight
          ? '0 8px 28px rgba(24,33,58,0.12)'
          : '0 10px 32px rgba(0,0,0,0.4)',
      }}
    >
      <div
        className="overflow-y-auto overscroll-contain"
        style={{ maxHeight: MAX_H }}
      >
        {atalhos.map((a, i) => (
          <button
            key={a.id}
            type="button"
            role="option"
            aria-selected={i === ativoIdx}
            className="w-full flex items-start gap-3 px-3.5 py-2.5 text-left transition-colors"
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
              className="w-7 h-7 rounded-[var(--radius-sm,8px)] flex items-center justify-center flex-shrink-0 mt-0.5"
              style={{
                background: isLight
                  ? 'rgba(212,175,55,0.1)'
                  : 'rgba(212,175,55,0.12)',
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
    </div>
  )
}
