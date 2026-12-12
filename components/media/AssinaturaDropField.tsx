'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Eraser, PenTool } from 'lucide-react'
import { showToast } from '@/lib/ui/toast'
import {
  ASSINATURA_INPUT_MAX_BYTES,
  canvasAssinaturaParaFile,
  isImageFile,
  isPdfFile,
} from '@/lib/media/image-process'
import {
  removerAssinaturaAdvogado,
  salvarAssinaturaAdvogado,
} from '@/lib/media/assinatura-upload'
import { MediaActionButton, MediaDropCard } from '@/components/media/MediaDropCard'

type Props = {
  supabase: SupabaseClient
  lawyerId: string
  signatureUrl?: string | null
  previewUrl?: string | null
  onChange: (path: string | null, preview: string | null) => void
  isLight?: boolean
  disabled?: boolean
}

export function AssinaturaDropField({
  supabase,
  lawyerId,
  signatureUrl,
  previewUrl,
  onChange,
  isLight,
  disabled,
}: Props) {
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [drawOpen, setDrawOpen] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)

  const acceptFile = useCallback((file: File) => {
    if (!isImageFile(file) && !isPdfFile(file)) {
      setError('Use PNG, JPG ou PDF.')
      return false
    }
    if (file.size > ASSINATURA_INPUT_MAX_BYTES) {
      setError('Arquivo muito grande (máximo 5 MB).')
      return false
    }
    setError(null)
    return true
  }, [])

  const handleFile = useCallback(
    async (file: File) => {
      if (disabled || !lawyerId) return
      setError(null)
      setUploading(true)
      setProgress(18)
      const tick = window.setInterval(() => {
        setProgress((p) => (p == null || p >= 90 ? p : p + 10))
      }, 200)
      try {
        const res = await salvarAssinaturaAdvogado(supabase, lawyerId, file)
        if ('error' in res) {
          setError(res.error)
          return
        }
        onChange(res.path, res.dataUrl)
        showToast('Assinatura atualizada', 'ok')
        setProgress(100)
      } finally {
        window.clearInterval(tick)
        setUploading(false)
        setProgress(null)
      }
    },
    [disabled, lawyerId, supabase, onChange],
  )

  async function remover() {
    if (disabled || uploading) return
    if (!confirm('Remover a assinatura?')) return
    setUploading(true)
    setError(null)
    const res = await removerAssinaturaAdvogado(supabase, lawyerId, signatureUrl)
    setUploading(false)
    if (res.error) {
      setError(res.error)
      return
    }
    onChange(null, null)
    showToast('Assinatura removida', 'ok')
  }

  useEffect(() => {
    if (!drawOpen || !canvasRef.current) return
    const c = canvasRef.current
    const ctx = c.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.strokeStyle = '#111111'
    ctx.lineWidth = 2.2
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
  }, [drawOpen])

  function pointerPos(e: React.PointerEvent<HTMLCanvasElement>) {
    const c = canvasRef.current!
    const r = c.getBoundingClientRect()
    return {
      x: ((e.clientX - r.left) / r.width) * c.width,
      y: ((e.clientY - r.top) / r.height) * c.height,
    }
  }

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    const c = canvasRef.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    drawing.current = true
    c.setPointerCapture(e.pointerId)
    const p = pointerPos(e)
    ctx.beginPath()
    ctx.moveTo(p.x, p.y)
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return
    const ctx = canvasRef.current?.getContext('2d')
    if (!ctx) return
    const p = pointerPos(e)
    ctx.lineTo(p.x, p.y)
    ctx.stroke()
  }

  function onPointerUp() {
    drawing.current = false
  }

  function limparCanvas() {
    const c = canvasRef.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, c.width, c.height)
  }

  async function salvarDesenho() {
    const c = canvasRef.current
    if (!c || !lawyerId) return
    setUploading(true)
    setError(null)
    try {
      const { file } = await canvasAssinaturaParaFile(c)
      const res = await salvarAssinaturaAdvogado(supabase, lawyerId, file)
      if ('error' in res) {
        setError(res.error)
        return
      }
      onChange(res.path, res.dataUrl)
      setDrawOpen(false)
      showToast('Assinatura atualizada', 'ok')
    } finally {
      setUploading(false)
    }
  }

  const muted = isLight ? '#5E5E5E' : '#999'

  return (
    <div className="space-y-3">
      <MediaDropCard
        labelSoltar="Solte para enviar a assinatura"
        hint="PNG, JPG ou PDF · até 5 MB · fundo branco removido automaticamente"
        acceptAttr="image/png,image/jpeg,image/webp,application/pdf,.png,.jpg,.jpeg,.webp,.pdf"
        acceptFile={acceptFile}
        onFile={handleFile}
        previewUrl={previewUrl}
        previewAlt="Assinatura"
        uploading={uploading}
        progress={progress}
        error={error}
        disabled={disabled}
        isLight={isLight}
        minHeight={160}
        emptyIcon={<PenTool size={28} color="rgba(212,175,55,0.45)" className="mb-2" />}
        preview={
          previewUrl ? (
            <div
              className="w-full max-w-[280px] rounded-xl mb-2 flex items-center justify-center overflow-hidden"
              style={{
                background:
                  'repeating-conic-gradient(#f3f3f3 0% 25%, #fff 0% 50%) 50% / 16px 16px',
                border: '1px solid rgba(212,175,55,0.2)',
                height: 88,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="Como fica na petição"
                style={{ maxHeight: 72, maxWidth: '92%', objectFit: 'contain' }}
              />
            </div>
          ) : undefined
        }
        actions={(open) =>
          previewUrl || signatureUrl ? (
            <>
              <MediaActionButton disabled={uploading || disabled} onClick={open}>
                Trocar
              </MediaActionButton>
              <MediaActionButton
                danger
                disabled={uploading || disabled}
                onClick={() => void remover()}
              >
                Remover
              </MediaActionButton>
            </>
          ) : null
        }
        footer={
          <p className="text-[11px]" style={{ color: muted }}>
            Prévia como fica na petição (fundo transparente sobre o papel).
          </p>
        }
      />

      <button
        type="button"
        disabled={disabled || uploading}
        onClick={() => setDrawOpen((v) => !v)}
        className="flex items-center gap-1.5 text-xs font-medium"
        style={{ color: '#D4AF37' }}
      >
        <PenTool size={13} />
        {drawOpen ? 'Fechar desenho' : 'Desenhar com o mouse/dedo'}
      </button>

      {drawOpen ? (
        <div
          className="rounded-2xl p-3 space-y-2"
          style={{
            border: '1px solid rgba(212,175,55,0.25)',
            background: isLight ? '#fff' : 'rgba(255,255,255,0.03)',
          }}
        >
          <canvas
            ref={canvasRef}
            width={560}
            height={180}
            className="w-full rounded-xl touch-none cursor-crosshair"
            style={{
              background: '#fff',
              border: '1px solid rgba(0,0,0,0.08)',
              maxHeight: 180,
            }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          />
          <div className="flex flex-wrap gap-2">
            <MediaActionButton onClick={limparCanvas} disabled={uploading}>
              <span className="inline-flex items-center gap-1">
                <Eraser size={12} /> Limpar
              </span>
            </MediaActionButton>
            <button
              type="button"
              disabled={uploading}
              onClick={() => void salvarDesenho()}
              className="btn-gold px-3 py-1.5 rounded-lg text-[11px] font-medium"
            >
              Usar desenho
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
