'use client'

/**
 * Preview a partir do próprio .docx (docx-preview, lazy).
 * Fallback: HTML + aviso discreto.
 */

import { useEffect, useRef, useState } from 'react'
import '@/components/agentes/sd-documento-editor.css'

type Props = {
  /** Blob do .docx a renderizar. */
  docxBlob: Blob | null
  /** HTML de fallback se o render falhar. */
  htmlFallback?: string | null
  className?: string
  /** Escala CSS (zoom). */
  scale?: number
}

export function DocxPreviewViewer({
  docxBlob,
  htmlFallback = null,
  className = '',
  scale = 1,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(false)

  useEffect(() => {
    let cancelled = false
    const host = hostRef.current
    if (!host) return
    host.innerHTML = ''
    setErro(null)

    if (!docxBlob) {
      setCarregando(false)
      return
    }

    setCarregando(true)
    void (async () => {
      try {
        const mod = await import('docx-preview')
        if (cancelled || !hostRef.current) return
        hostRef.current.innerHTML = ''
        await mod.renderAsync(docxBlob, hostRef.current, undefined, {
          className: 'docx',
          inWrapper: true,
          ignoreWidth: false,
          ignoreHeight: false,
          breakPages: true,
          renderHeaders: true,
          renderFooters: true,
          renderFootnotes: true,
        })
        if (!cancelled) setErro(null)
      } catch {
        if (!cancelled) {
          setErro('Prévia do .docx indisponível — exibindo HTML.')
        }
      } finally {
        if (!cancelled) setCarregando(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [docxBlob])

  const showFallback = Boolean(erro && htmlFallback)

  return (
    <div className={`relative min-h-0 flex-1 ${className}`}>
      {carregando ? (
        <p className="absolute left-3 top-3 z-10 text-xs text-black/50">
          Montando prévia do arquivo…
        </p>
      ) : null}
      {erro ? (
        <p className="absolute left-3 top-3 z-10 rounded bg-white/90 px-2 py-1 text-[11px] text-amber-800 shadow-sm">
          {erro}
        </p>
      ) : null}
      <div
        className="sd-docx-preview-host h-full w-full"
        style={{
          transform: `scale(${scale})`,
          transformOrigin: 'top center',
        }}
      >
        <div
          ref={hostRef}
          className={showFallback ? 'hidden' : 'mx-auto'}
          aria-hidden={showFallback}
        />
        {showFallback ? (
          <div
            className="folha-pagina mx-auto"
            // HTML de fallback já sanitizado na origem (preview gerado pelo app).
            dangerouslySetInnerHTML={{ __html: htmlFallback || '' }}
          />
        ) : null}
      </div>
    </div>
  )
}
