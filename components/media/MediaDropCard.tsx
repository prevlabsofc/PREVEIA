'use client'

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { Loader2, Upload } from 'lucide-react'
import { registerDropZone } from '@/components/media/drop-registry'

type Props = {
  labelSoltar: string
  hint?: string
  acceptAttr: string
  acceptFile: (file: File) => boolean
  onFile: (file: File) => void | Promise<void>
  /** Preview já salvo (URL). */
  previewUrl?: string | null
  previewAlt?: string
  /** Conteúdo customizado no lugar da prévia padrão. */
  preview?: ReactNode
  circularPreview?: boolean
  uploading?: boolean
  progress?: number | null
  error?: string | null
  disabled?: boolean
  isLight?: boolean
  compact?: boolean
  enablePaste?: boolean
  onClickArea?: () => void
  /** Botões sob a prévia (Trocar, Remover, Recortar…). Recebe openPicker. */
  actions?: ReactNode | ((openPicker: () => void) => ReactNode)
  /** Extra abaixo (ex.: checkbox fundo transparente). */
  footer?: ReactNode
  emptyIcon?: ReactNode
  className?: string
  minHeight?: number
}

/**
 * Card inteiro como área de soltar: clique, drag (página), Ctrl+V.
 * Destaca com borda dourada tracejada ao arrastar arquivo.
 */
export function MediaDropCard({
  labelSoltar,
  hint,
  acceptAttr,
  acceptFile,
  onFile,
  previewUrl,
  previewAlt = 'Prévia',
  preview,
  circularPreview,
  uploading,
  progress,
  error,
  disabled,
  isLight = false,
  compact,
  onClickArea,
  actions,
  footer,
  emptyIcon,
  className,
  minHeight,
}: Props) {
  const reactId = useId()
  const id = `media-drop-${reactId}`
  const rootRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [pageDrag, setPageDrag] = useState(false)
  const [hover, setHover] = useState(false)
  const [previewBroken, setPreviewBroken] = useState(false)
  const busy = Boolean(uploading || disabled)

  useEffect(() => {
    const el = rootRef.current
    if (!el || disabled) return
    return registerDropZone({
      id,
      el,
      setPageDrag,
      setHover,
      accept: acceptFile,
      onFile: (f) => {
        void onFile(f)
      },
    })
  }, [id, disabled, acceptFile, onFile])

  useEffect(() => {
    setPreviewBroken(false)
  }, [previewUrl])

  const highlighted = pageDrag && hover
  const muted = isLight ? '#6B7280' : '#888'
  const title = isLight ? '#1E1E1E' : '#fff'
  const h = minHeight ?? (compact ? 132 : 168)

  function openPicker() {
    if (busy) return
    if (onClickArea) {
      onClickArea()
      return
    }
    fileRef.current?.click()
  }

  return (
    <div className={className}>
      <div
        ref={rootRef}
        role="button"
        tabIndex={busy ? -1 : 0}
        aria-label={labelSoltar}
        onClick={() => openPicker()}
        onKeyDown={(e) => {
          const t = e.target as HTMLElement | null
          if (
            t &&
            (t.tagName === 'INPUT' ||
              t.tagName === 'TEXTAREA' ||
              t.isContentEditable)
          ) {
            return
          }
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            openPicker()
          }
        }}
        className="relative flex flex-col items-center justify-center rounded-2xl transition-all outline-none"
        style={{
          minHeight: h,
          padding: compact ? 12 : 16,
          cursor: busy ? 'default' : 'pointer',
          border: highlighted
            ? '2px dashed #D4AF37'
            : pageDrag
              ? '2px dashed rgba(212,175,55,0.35)'
              : `1px dashed ${isLight ? 'rgba(212,175,55,0.45)' : 'rgba(212,175,55,0.3)'}`,
          background: highlighted
            ? 'rgba(212,175,55,0.12)'
            : pageDrag
              ? 'rgba(212,175,55,0.05)'
              : isLight
                ? 'rgba(212,175,55,0.04)'
                : 'rgba(212,175,55,0.03)',
          boxShadow: highlighted ? '0 0 0 1px rgba(212,175,55,0.25)' : undefined,
        }}
      >
        {highlighted ? (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 pointer-events-none rounded-2xl">
            <Upload size={28} color="#D4AF37" strokeWidth={1.5} />
            <p className="text-sm font-semibold text-center px-3" style={{ color: '#D4AF37' }}>
              {labelSoltar}
            </p>
          </div>
        ) : null}

        <div
          className="flex flex-col items-center w-full"
          style={{ opacity: highlighted ? 0.15 : 1 }}
        >
          {preview ? (
            preview
          ) : previewUrl && !previewBroken ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt={previewAlt}
              className={circularPreview ? 'rounded-full object-cover mb-3' : 'object-contain mb-3'}
              style={
                circularPreview
                  ? { width: compact ? 72 : 96, height: compact ? 72 : 96 }
                  : {
                      maxWidth: '100%',
                      maxHeight: compact ? 72 : 96,
                      width: 'auto',
                      height: 'auto',
                    }
              }
              onError={() => setPreviewBroken(true)}
            />
          ) : (
            emptyIcon || (
              <Upload size={compact ? 20 : 24} color="rgba(212,175,55,0.5)" className="mb-2" />
            )
          )}

          {uploading ? (
            <div className="w-full max-w-[220px] mt-1 space-y-2">
              <div className="flex items-center justify-center gap-2 text-xs" style={{ color: muted }}>
                <Loader2 size={14} className="animate-spin" color="#D4AF37" />
                Enviando…
              </div>
              <div
                className="h-1.5 rounded-full overflow-hidden"
                style={{ background: isLight ? '#E8E8E8' : 'rgba(255,255,255,0.08)' }}
              >
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.min(100, Math.max(8, progress ?? 55))}%`,
                    background: 'linear-gradient(90deg, #D4AF37, #F0D78C)',
                  }}
                />
              </div>
            </div>
          ) : (
            <p className="text-xs text-center px-2" style={{ color: muted }}>
              {hint || 'Arraste, clique ou cole (Ctrl+V)'}
            </p>
          )}
        </div>

        <input
          ref={fileRef}
          type="file"
          accept={acceptAttr}
          className="hidden"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f && acceptFile(f)) void onFile(f)
          }}
          onClick={(e) => e.stopPropagation()}
        />
      </div>

      {error ? (
        <p className="text-xs mt-2" style={{ color: '#EF4444' }} role="alert">
          {error}
        </p>
      ) : null}

      {actions && !uploading ? (
        <div
          className="flex flex-wrap items-center gap-2 mt-2"
          onClick={(e) => e.stopPropagation()}
        >
          {typeof actions === 'function' ? actions(openPicker) : actions}
        </div>
      ) : null}

      {footer ? (
        <div className="mt-2" onClick={(e) => e.stopPropagation()}>
          {footer}
        </div>
      ) : null}

      {/* texto auxiliar para leitores — título oculto no card */}
      <span className="sr-only" style={{ color: title }}>
        {labelSoltar}
      </span>
    </div>
  )
}

export function MediaActionButton({
  children,
  onClick,
  disabled,
  danger,
}: {
  children: ReactNode
  onClick: () => void
  disabled?: boolean
  danger?: boolean
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors"
      style={{
        color: danger ? '#EF4444' : '#D4AF37',
        border: `1px solid ${danger ? 'rgba(239,68,68,0.35)' : 'rgba(212,175,55,0.35)'}`,
        background: 'transparent',
        opacity: disabled ? 0.5 : 1,
      }}
    >
      {children}
    </button>
  )
}
