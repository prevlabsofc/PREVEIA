'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Camera, Loader2, RefreshCw, Upload, X } from 'lucide-react'
import { useEscapeKey } from '@/lib/use-escape-key'
import { captureException } from '@/lib/monitoring/sentry'

type Props = {
  open: boolean
  isLight?: boolean
  onCancel: () => void
  /** Data URL ou object URL da foto capturada. */
  onCaptured: (imageSrc: string) => void
  /** Abre o seletor de arquivo (fallback sem webcam). */
  onEscolherArquivo?: () => void
}

type Fase = 'loading' | 'live' | 'preview' | 'denied' | 'policy' | 'error'

const RING = 260
const MSG_POLICY =
  'Este recurso está indisponível no momento. Tente escolher um arquivo.'

function cameraPermitidaPelaPolitica(): boolean {
  const doc = document as Document & {
    permissionsPolicy?: { allowsFeature: (feature: string) => boolean }
    featurePolicy?: { allowsFeature: (feature: string) => boolean }
  }
  if (typeof doc.permissionsPolicy?.allowsFeature === 'function') {
    return doc.permissionsPolicy.allowsFeature('camera')
  }
  if (typeof doc.featurePolicy?.allowsFeature === 'function') {
    return doc.featurePolicy.allowsFeature('camera')
  }
  return true
}

function pareceErroPermissionsPolicy(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '')
  return /permissions?\s*policy/i.test(msg)
}

async function estadoPermissaoCamera(): Promise<PermissionState | null> {
  try {
    if (!navigator.permissions?.query) return null
    const status = await navigator.permissions.query({
      name: 'camera' as PermissionName,
    })
    return status.state
  } catch {
    return null
  }
}

/**
 * Webcam no desktop: prévia ao vivo com contorno circular,
 * Tirar foto / Tirar de novo / Usar esta foto.
 */
export function SelfieCaptureModal({
  open,
  isLight = false,
  onCancel,
  onCaptured,
  onEscolherArquivo,
}: Props) {
  const [mounted, setMounted] = useState(false)
  const [fase, setFase] = useState<Fase>('loading')
  const [erroMsg, setErroMsg] = useState('')
  const [previewSrc, setPreviewSrc] = useState<string | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  useEffect(() => setMounted(true), [])

  const pararStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
  }, [])

  const registrarBloqueioPolitica = useCallback((err: unknown) => {
    console.error('[selfie] câmera bloqueada por Permissions-Policy', err)
    captureException(err instanceof Error ? err : new Error(String(err)), {
      tags: { feature: 'selfie_camera', cause: 'permissions_policy' },
    })
  }, [])

  const iniciarCamera = useCallback(async () => {
    setFase('loading')
    setErroMsg('')
    setPreviewSrc(null)
    pararStream()

    if (!navigator.mediaDevices?.getUserMedia) {
      setFase('error')
      setErroMsg('Este navegador não oferece acesso à webcam. Use “Escolher arquivo” ou arraste uma imagem.')
      return
    }

    if (!cameraPermitidaPelaPolitica()) {
      setFase('policy')
      setErroMsg(MSG_POLICY)
      registrarBloqueioPolitica(
        new Error('Permissions-Policy: camera não permitida neste documento'),
      )
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      })
      streamRef.current = stream
      const video = videoRef.current
      if (video) {
        video.srcObject = stream
        await video.play().catch(() => undefined)
      }
      setFase('live')
    } catch (err) {
      const name = err instanceof DOMException ? err.name : ''
      const deniedLike =
        name === 'NotAllowedError' || name === 'PermissionDeniedError'

      if (deniedLike) {
        const estado = await estadoPermissaoCamera()
        // Política do site, ou NotAllowedError sem o usuário ter negado (sem prompt).
        const bloqueioPolitica =
          !cameraPermitidaPelaPolitica() ||
          pareceErroPermissionsPolicy(err) ||
          estado === 'prompt'
        if (bloqueioPolitica) {
          setFase('policy')
          setErroMsg(MSG_POLICY)
          registrarBloqueioPolitica(err)
          return
        }
        setFase('denied')
        return
      }

      setFase('error')
      setErroMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível abrir a câmera. Use arrastar ou escolher arquivo.',
      )
    }
  }, [pararStream, registrarBloqueioPolitica])

  useEffect(() => {
    if (!open) {
      pararStream()
      setPreviewSrc(null)
      setFase('loading')
      return
    }
    void iniciarCamera()
    return () => pararStream()
  }, [open, iniciarCamera, pararStream])

  useEscapeKey(open, onCancel)

  function tirarFoto() {
    const video = videoRef.current
    if (!video || video.readyState < 2) return
    const w = video.videoWidth || 640
    const h = video.videoHeight || 480
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    // Espelha como o usuário vê no preview
    ctx.translate(w, 0)
    ctx.scale(-1, 1)
    ctx.drawImage(video, 0, 0, w, h)
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92)
    setPreviewSrc(dataUrl)
    setFase('preview')
    // Mantém stream para “Tirar de novo” ser rápido
  }

  function tirarDeNovo() {
    setPreviewSrc(null)
    setFase('live')
    void videoRef.current?.play().catch(() => undefined)
  }

  function usarEsta() {
    if (!previewSrc) return
    pararStream()
    onCaptured(previewSrc)
  }

  if (!open || !mounted) return null

  const title = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#6B7280' : '#9ca3af'
  const shell = isLight ? '#fff' : '#141410'
  const border = isLight ? '#E8E8E8' : 'rgba(255,255,255,0.1)'
  const falha = fase === 'denied' || fase === 'policy' || fase === 'error'

  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(6px)' }}
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Tirar selfie"
        className="w-full max-w-md rounded-2xl p-5 shadow-xl"
        style={{ background: shell, border: `1px solid ${border}` }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold flex items-center gap-2" style={{ color: title }}>
            <Camera size={16} color="#D4AF37" /> Tirar selfie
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

        {falha && (
          <div className="space-y-3 mb-4">
            <p className="text-sm" style={{ color: title }}>
              {fase === 'denied'
                ? 'Permissão da câmera negada'
                : fase === 'policy'
                  ? 'Câmera indisponível'
                  : 'Não foi possível usar a webcam'}
            </p>
            <div
              className="rounded-xl p-3 text-xs leading-relaxed space-y-2"
              style={{
                background: isLight ? '#F8F8F8' : 'rgba(255,255,255,0.04)',
                color: muted,
                border: `1px solid ${border}`,
              }}
            >
              {fase === 'denied' ? (
                <>
                  <p>Para liberar a câmera neste navegador:</p>
                  <ol className="list-decimal pl-4 space-y-1">
                    <li>Clique no ícone de cadeado/câmera na barra de endereço.</li>
                    <li>Permita o acesso à câmera para este site.</li>
                    <li>Recarregue a página ou toque em “Tentar de novo”.</li>
                  </ol>
                  <p className="pt-1">
                    Enquanto isso, você pode <strong>arrastar</strong> ou{' '}
                    <strong>escolher um arquivo</strong> normalmente.
                  </p>
                </>
              ) : (
                <p>{fase === 'policy' ? MSG_POLICY : erroMsg}</p>
              )}
            </div>
            <div className="flex flex-wrap gap-2 justify-end">
              <button
                type="button"
                onClick={onCancel}
                className="px-4 py-2.5 rounded-xl text-sm"
                style={{ color: muted, border: `1px solid ${border}` }}
              >
                Fechar
              </button>
              {onEscolherArquivo ? (
                <button
                  type="button"
                  onClick={onEscolherArquivo}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm"
                  style={{ color: title, border: `1px solid ${border}` }}
                >
                  <Upload size={14} /> Escolher um arquivo
                </button>
              ) : null}
              {fase !== 'policy' ? (
                <button
                  type="button"
                  onClick={() => void iniciarCamera()}
                  className="btn-gold flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm"
                >
                  <RefreshCw size={14} /> Tentar de novo
                </button>
              ) : null}
            </div>
          </div>
        )}

        {(fase === 'loading' || fase === 'live' || fase === 'preview') && (
          <>
            <div className="flex justify-center mb-4">
              <div
                className="relative overflow-hidden rounded-full"
                style={{
                  width: RING,
                  height: RING,
                  background: '#0a0a0a',
                  boxShadow: '0 0 0 3px rgba(212,175,55,0.5)',
                }}
              >
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className="absolute inset-0 w-full h-full object-cover"
                  style={{
                    transform: 'scaleX(-1)',
                    opacity: fase === 'preview' ? 0 : 1,
                  }}
                />
                {fase === 'preview' && previewSrc ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={previewSrc}
                    alt="Prévia"
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                ) : null}
                {fase === 'loading' && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <Loader2 size={28} className="animate-spin" color="#D4AF37" />
                  </div>
                )}
              </div>
            </div>

            <p className="text-xs text-center mb-4" style={{ color: muted }}>
              {fase === 'preview'
                ? 'Gostou? Use esta foto ou tire de novo.'
                : 'Centralize o rosto no círculo e tire a foto.'}
            </p>

            <div className="flex flex-wrap gap-2 justify-center">
              {fase === 'live' && (
                <button
                  type="button"
                  onClick={tirarFoto}
                  className="btn-gold flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm"
                >
                  <Camera size={15} /> Tirar foto
                </button>
              )}
              {fase === 'preview' && (
                <>
                  <button
                    type="button"
                    onClick={tirarDeNovo}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm"
                    style={{ color: muted, border: `1px solid ${border}` }}
                  >
                    <RefreshCw size={14} /> Tirar de novo
                  </button>
                  <button
                    type="button"
                    onClick={usarEsta}
                    className="btn-gold flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm"
                  >
                    Usar esta foto
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={onCancel}
                className="px-4 py-2.5 rounded-xl text-sm"
                style={{ color: muted }}
              >
                Cancelar
              </button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  )
}
