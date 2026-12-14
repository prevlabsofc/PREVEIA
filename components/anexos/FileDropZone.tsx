'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Upload } from 'lucide-react'

type Props = {
  children: ReactNode
  disabled?: boolean
  onFiles: (files: File[]) => void
  className?: string
  /** Quando true, também captura paste na janela (Ctrl+V). */
  enablePaste?: boolean
}

/**
 * Overlay fullscreen "Solte aqui" (estilo WhatsApp Web / ChatGPT)
 * ao arrastar arquivos sobre a área envolvida.
 */
export function FileDropZone({
  children,
  disabled,
  onFiles,
  className,
  enablePaste = true,
}: Props) {
  const [dragging, setDragging] = useState(false)
  const depth = useRef(0)

  const reset = useCallback(() => {
    depth.current = 0
    setDragging(false)
  }, [])

  const onDragEnter = useCallback(
    (e: React.DragEvent) => {
      if (disabled) return
      if (!e.dataTransfer?.types?.includes('Files')) return
      e.preventDefault()
      e.stopPropagation()
      depth.current += 1
      setDragging(true)
    },
    [disabled],
  )

  const onDragLeave = useCallback(
    (e: React.DragEvent) => {
      if (disabled) return
      e.preventDefault()
      e.stopPropagation()
      depth.current = Math.max(0, depth.current - 1)
      if (depth.current === 0) setDragging(false)
    },
    [disabled],
  )

  const onDragOver = useCallback(
    (e: React.DragEvent) => {
      if (disabled) return
      if (!e.dataTransfer?.types?.includes('Files')) return
      e.preventDefault()
      e.stopPropagation()
      e.dataTransfer.dropEffect = 'copy'
    },
    [disabled],
  )

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      if (disabled) return
      e.preventDefault()
      e.stopPropagation()
      reset()
      const files = Array.from(e.dataTransfer?.files || [])
      if (files.length) onFiles(files)
    },
    [disabled, onFiles, reset],
  )

  useEffect(() => {
    if (!enablePaste || disabled) return
    function onPaste(e: ClipboardEvent) {
      const items = e.clipboardData?.items
      if (!items?.length) return
      const files: File[] = []
      for (const item of Array.from(items)) {
        if (item.kind === 'file') {
          const f = item.getAsFile()
          if (f) files.push(f)
        }
      }
      if (files.length) {
        e.preventDefault()
        onFiles(files)
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [enablePaste, disabled, onFiles])

  // Sem display:flex inline — senão anula `hidden` / `md:flex` do chat mobile.
  const forceHidden = Boolean(className && /(^|\s)hidden(\s|$)/.test(className))

  return (
    <div
      className={`relative min-h-0 flex-col ${forceHidden ? '' : 'flex'} ${className || ''}`}
      onDragEnter={onDragEnter}
      onDragLeave={onDragLeave}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      {children}
      {dragging && (
        <div
          className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-3 pointer-events-none"
          style={{
            background: 'rgba(10, 8, 4, 0.72)',
            backdropFilter: 'blur(2px)',
          }}
          aria-live="polite"
        >
          <div
            className="flex flex-col items-center gap-3 px-8 py-10 rounded-2xl"
            style={{
              border: '2px dashed #D4AF37',
              background: 'rgba(212,175,55,0.08)',
              boxShadow: '0 0 40px rgba(212,175,55,0.15)',
            }}
          >
            <Upload size={40} color="#D4AF37" strokeWidth={1.5} />
            <p className="text-lg font-bold" style={{ color: '#D4AF37' }}>
              Solte aqui
            </p>
            <p className="text-xs" style={{ color: 'rgba(212,175,55,0.75)' }}>
              Imagens, PDF, DOC, planilhas e TXT
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
