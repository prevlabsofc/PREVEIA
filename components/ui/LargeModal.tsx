'use client'

import {
  useCallback,
  useEffect,
  useId,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useEscapeKey } from '@/lib/use-escape-key'

export type LargeModalProps = {
  open: boolean
  onClose: () => void
  title: string
  isLight?: boolean
  children: ReactNode
  footer?: ReactNode | ((requestClose: () => void) => ReactNode)
  /** Pede confirmação ao fechar (ESC, overlay ou X). */
  dirty?: boolean
  confirmDiscardMessage?: string
}

export function LargeModal({
  open,
  onClose,
  title,
  isLight,
  children,
  footer,
  dirty = false,
  confirmDiscardMessage = 'Descartar alterações não salvas?',
}: LargeModalProps) {
  const titleId = useId()
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  const requestClose = useCallback(() => {
    if (dirty && typeof window !== 'undefined' && !window.confirm(confirmDiscardMessage)) {
      return
    }
    onClose()
  }, [confirmDiscardMessage, dirty, onClose])

  useEscapeKey(open, requestClose)

  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [open])

  if (!open || !mounted) return null

  const text = isLight ? '#1E1E1E' : '#ffffff'
  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  const shellBg = isLight ? '#ffffff' : '#141410'
  const borderColor = isLight ? '#EDEDED' : 'rgba(255,255,255,0.08)'

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-8"
      style={{
        background: 'rgba(0,0,0,0.6)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
      }}
      data-modal-open="true"
      onClick={requestClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex w-full max-w-[960px] max-h-[calc(100vh-64px)] flex-col overflow-hidden rounded-2xl shadow-2xl"
        style={{
          background: shellBg,
          border: `1px solid ${borderColor}`,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <header
          className="flex flex-shrink-0 items-center justify-between gap-4 border-b px-7 py-5 sm:px-8"
          style={{ borderColor }}
        >
          <h2 id={titleId} className="text-lg font-bold" style={{ color: text }}>
            {title}
          </h2>
          <button
            type="button"
            onClick={requestClose}
            className="rounded-lg p-1.5 transition-colors hover:bg-white/5"
            aria-label="Fechar"
          >
            <X size={20} color={muted} />
          </button>
        </header>

        <div className="modal-form-scope min-h-0 flex-1 overflow-y-auto scroll-area px-7 py-6 sm:px-8">
          {children}
        </div>

        {footer ? (
          <footer
            className="flex flex-shrink-0 flex-wrap items-center justify-end gap-3 border-t px-7 py-5 sm:px-8"
            style={{ borderColor }}
          >
            {typeof footer === 'function' ? footer(requestClose) : footer}
          </footer>
        ) : null}
      </div>
    </div>,
    document.body,
  )
}