'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Loader2, X, ZoomIn, ZoomOut } from 'lucide-react'
import { useEscapeKey } from '@/lib/use-escape-key'
import { SELFIE_MAX_PX, comprimirSelfie } from '@/lib/selfie/comprimir'

type Props = {
  open: boolean
  imageSrc: string
  isLight?: boolean
  onCancel: () => void
  onConfirm: (file: File) => void | Promise<void>
}

const VIEW = 280

/**
 * Recorte circular com arrastar + zoom. Exporta JPEG quadrado 512×512
 * (conteúdo do círculo), pronto para compressão/upload.
 */
export function CircularCropModal({
  open,
  imageSrc,
  isLight = false,
  onCancel,
  onConfirm,
}: Props) {
  const [mounted, setMounted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [scale, setScale] = useState(1)
  const [minScale, setMinScale] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [imgSize, setImgSize] = useState({ w: 0, h: 0 })
  const dragRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null)
  const imgRef = useRef<HTMLImageElement | null>(null)

  useEffect(() => setMounted(true), [])

  useEscapeKey(open, onCancel)

  useEffect(() => {
    if (!open) return
    setBusy(false)
    setScale(1)
    setOffset({ x: 0, y: 0 })
    const img = new Image()
    img.onload = () => {
      const w = img.naturalWidth
      const h = img.naturalHeight
      setImgSize({ w, h })
      const cover = Math.max(VIEW / w, VIEW / h)
      setMinScale(cover)
      setScale(cover)
      setOffset({ x: (VIEW - w * cover) / 2, y: (VIEW - h * cover) / 2 })
      imgRef.current = img
    }
    img.src = imageSrc
  }, [open, imageSrc])

  const clampOffset = useCallback(
    (x: number, y: number, s: number) => {
      const dw = imgSize.w * s
      const dh = imgSize.h * s
      const minX = VIEW - dw
      const minY = VIEW - dh
      return {
        x: Math.min(0, Math.max(minX, x)),
        y: Math.min(0, Math.max(minY, y)),
      }
    },
    [imgSize],
  )

  function onPointerDown(e: React.PointerEvent) {
    ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
    dragRef.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y }
  }

  function onPointerMove(e: React.PointerEvent) {
    const d = dragRef.current
    if (!d) return
    const next = clampOffset(d.ox + (e.clientX - d.x), d.oy + (e.clientY - d.y), scale)
    setOffset(next)
  }

  function onPointerUp() {
    dragRef.current = null
  }

  function changeScale(next: number) {
    const s = Math.max(minScale, Math.min(minScale * 4, next))
    const cx = VIEW / 2
    const cy = VIEW / 2
    const rx = (cx - offset.x) / scale
    const ry = (cy - offset.y) / scale
    const nx = cx - rx * s
    const ny = cy - ry * s
    setScale(s)
    setOffset(clampOffset(nx, ny, s))
  }

  async function confirmar() {
    const img = imgRef.current
    if (!img || busy) return
    setBusy(true)
    try {
      const out = document.createElement('canvas')
      out.width = SELFIE_MAX_PX
      out.height = SELFIE_MAX_PX
      const ctx = out.getContext('2d')
      if (!ctx) {
        setBusy(false)
        return
      }

      // Mapeia o círculo VIEW→512 a partir da imagem com scale/offset
      const factor = SELFIE_MAX_PX / VIEW
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, SELFIE_MAX_PX, SELFIE_MAX_PX)
      ctx.drawImage(
        img,
        offset.x * factor,
        offset.y * factor,
        imgSize.w * scale * factor,
        imgSize.h * scale * factor,
      )

      const blob: Blob | null = await new Promise((resolve) =>
        out.toBlob((b) => resolve(b), 'image/jpeg', 0.92),
      )
      if (!blob) {
        setBusy(false)
        return
      }
      const file = await comprimirSelfie(blob, { nome: 'selfie' })
      await onConfirm(file)
    } finally {
      setBusy(false)
    }
  }

  if (!open || !mounted) return null

  const title = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#6B7280' : '#9ca3af'
  const shell = isLight ? '#fff' : '#141410'
  const border = isLight ? '#E8E8E8' : 'rgba(255,255,255,0.1)'

  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(6px)' }}
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Recortar foto"
        className="w-full max-w-md rounded-2xl p-5 shadow-xl"
        style={{ background: shell, border: `1px solid ${border}` }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-bold" style={{ color: title }}>
            Ajustar foto
          </h3>
          <button
            type="button"
            aria-label="Fechar"
            onClick={onCancel}
            className="p-1.5 rounded-lg"
            style={{ color: muted }}
          >
            <X size={18} />
          </button>
        </div>

        <p className="text-xs mb-3" style={{ color: muted }}>
          Arraste para enquadrar e use o zoom. A área dentro do círculo será a sua foto de perfil.
        </p>

        <div className="flex justify-center mb-4">
          <div
            className="relative touch-none select-none overflow-hidden rounded-full cursor-grab active:cursor-grabbing"
            style={{
              width: VIEW,
              height: VIEW,
              background: '#111',
              boxShadow: '0 0 0 2px rgba(212,175,55,0.55)',
            }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageSrc}
              alt=""
              draggable={false}
              style={{
                position: 'absolute',
                width: imgSize.w * scale,
                height: imgSize.h * scale,
                left: offset.x,
                top: offset.y,
                maxWidth: 'none',
                pointerEvents: 'none',
                userSelect: 'none',
              }}
            />
          </div>
        </div>

        <div className="flex items-center gap-3 mb-5 px-1">
          <ZoomOut size={16} style={{ color: muted }} />
          <input
            type="range"
            min={minScale}
            max={minScale * 4}
            step={0.01}
            value={scale}
            onChange={(e) => changeScale(Number(e.target.value))}
            className="flex-1 accent-[#D4AF37]"
          />
          <ZoomIn size={16} style={{ color: muted }} />
        </div>

        <div className="flex gap-2 justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2.5 rounded-xl text-sm"
            style={{
              color: muted,
              border: `1px solid ${border}`,
            }}
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={busy || !imgSize.w}
            onClick={() => void confirmar()}
            className="btn-gold flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm"
          >
            {busy ? (
              <>
                <Loader2 size={15} className="animate-spin" /> Processando…
              </>
            ) : (
              'Usar recorte'
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
