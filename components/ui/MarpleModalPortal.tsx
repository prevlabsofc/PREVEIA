'use client'

import {
  useCallback,
  useEffect,
  useId,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useEscapeKey } from '@/lib/use-escape-key'

/**
 * Renderiza em document.body para não ser cortado por
 * ancestors com transform/overflow (FadeUp / framer-motion)
 * e para cobrir sidebar + header (z-index acima de ambos).
 */
export function MarpleModalPortal({
  open,
  children,
}: {
  open: boolean
  children: ReactNode
}) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  if (!open || !mounted) return null
  return createPortal(children, document.body)
}

export type MarpleModalProps = {
  open: boolean
  onClose: () => void
  title: ReactNode
  children: ReactNode
  footer?: ReactNode
  /** Classes de largura máxima (ex.: max-w-md, max-w-2xl). */
  maxWidthClass?: string
  shellStyle?: CSSProperties
  /** Painel lateral (direita) em vez de centralizado. */
  side?: 'center' | 'right'
  /** Largura do painel lateral. */
  sideWidthClass?: string
  isLight?: boolean
  /** id do título para aria-labelledby. */
  titleId?: string
}

/**
 * Modal padronizado: portal no body, overlay tela cheia (z-200),
 * shell com max-height calc(100dvh - 32px), header/footer fixos,
 * corpo com overflow-y:auto.
 */
export function MarpleModal({
  open,
  onClose,
  title,
  children,
  footer,
  maxWidthClass = 'max-w-md',
  shellStyle,
  side = 'center',
  sideWidthClass = 'md:w-[720px]',
  isLight = false,
  titleId: titleIdProp,
}: MarpleModalProps) {
  const autoId = useId()
  const titleId = titleIdProp || autoId

  const requestClose = useCallback(() => {
    onClose()
  }, [onClose])

  useEscapeKey(open, requestClose)

  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [open])

  const shellBg = isLight ? '#ffffff' : '#0A0A0A'
  const borderColor = isLight
    ? '1px solid #EDEDED'
    : '1px solid rgba(212,175,55,0.2)'
  const text = isLight ? '#1E1E1E' : '#ffffff'
  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  const divider = isLight ? '#EDEDED' : 'rgba(255,255,255,0.06)'

  const shell = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className={
        side === 'right'
          ? `marple-modal-shell h-full w-full ${sideWidthClass} max-w-full rounded-none border-y-0 border-r-0`
          : `marple-modal-shell ${maxWidthClass}`
      }
      style={{
        background: shellBg,
        border: borderColor,
        ...(side === 'right'
          ? { maxHeight: '100dvh', borderRadius: 0, marginLeft: 'auto' }
          : undefined),
        ...shellStyle,
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div
        className="marple-modal-header px-5 sm:px-6 pt-5 pb-3 border-b"
        style={{ borderColor: divider }}
      >
        <h2 id={titleId} className="text-lg font-bold min-w-0 pr-2" style={{ color: text }}>
          {title}
        </h2>
        <button
          type="button"
          onClick={requestClose}
          className="rounded-lg p-1.5 flex-shrink-0 transition-colors hover:bg-white/5"
          aria-label="Fechar"
          style={{ color: muted }}
        >
          <X size={20} />
        </button>
      </div>
      <div className="marple-modal-body px-5 sm:px-6 py-4">{children}</div>
      {footer ? (
        <div
          className="marple-modal-footer px-5 sm:px-6 py-4 border-t"
          style={{ borderColor: divider }}
        >
          {footer}
        </div>
      ) : null}
    </div>
  )

  return (
    <MarpleModalPortal open={open}>
      <div
        className={
          side === 'right'
            ? 'marple-modal-overlay !items-stretch !justify-end !p-0'
            : 'marple-modal-overlay'
        }
        style={{
          background: side === 'right' ? 'rgba(0,0,0,0.45)' : undefined,
          backdropFilter: side === 'right' ? 'none' : undefined,
        }}
        data-modal-open="true"
        onClick={requestClose}
      >
        {shell}
      </div>
    </MarpleModalPortal>
  )
}
