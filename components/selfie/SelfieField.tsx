'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Camera } from 'lucide-react'
import { showToast } from '@/lib/ui/toast'
import { isDispositivoMovel } from '@/lib/selfie/dispositivo'
import {
  removerSelfieAdvogado,
  salvarSelfieAdvogado,
} from '@/lib/selfie/upload'
import {
  precisaAssinarSelfieSrc,
  resolverSelfieSrc,
  srcSelfieSeguroSincrono,
} from '@/lib/selfie/resolve-src'
import { comprimirSelfie } from '@/lib/selfie/comprimir'
import {
  isImageFile,
  recorteCircularCentralizado,
  SELFIE_INPUT_MAX_BYTES,
} from '@/lib/media/image-process'
import { CircularCropModal } from '@/components/selfie/CircularCropModal'
import { SelfieCaptureModal } from '@/components/selfie/SelfieCaptureModal'
import { MediaActionButton, MediaDropCard } from '@/components/media/MediaDropCard'

type Props = {
  lawyerId: string
  supabase: SupabaseClient
  value?: string | null
  isLight?: boolean
  compact?: boolean
  onChange: (url: string | null) => void
  autoUpload?: boolean
  onFileReady?: (file: File) => void | Promise<void>
}

/**
 * Foto de perfil: card inteiro solta arquivo, Ctrl+V, clique e "Tirar selfie".
 * Recorte circular automático ao soltar; [Recortar] para ajustar.
 */
export function SelfieField({
  lawyerId,
  supabase,
  value,
  isLight = false,
  compact = false,
  onChange,
  autoUpload = true,
  onFileReady,
}: Props) {
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cropSrc, setCropSrc] = useState<string | null>(null)
  const [webcamOpen, setWebcamOpen] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(() =>
    srcSelfieSeguroSincrono(value),
  )
  const sourceForRecropRef = useRef<string | null>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const filePickerRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let cancelled = false
    const raw = value || null
    if (!raw) {
      setPreviewUrl(null)
      return
    }
    if (!precisaAssinarSelfieSrc(raw)) {
      setPreviewUrl(srcSelfieSeguroSincrono(raw))
      return
    }
    // Nunca usar path cru como preview (evita GET no domínio → 404).
    setPreviewUrl(null)
    void resolverSelfieSrc(supabase, raw).then((signed) => {
      if (!cancelled) setPreviewUrl(signed)
    })
    return () => {
      cancelled = true
    }
  }, [supabase, value])

  const keepSource = useCallback((url: string | null) => {
    const prev = sourceForRecropRef.current
    if (prev && prev.startsWith('blob:') && prev !== url) URL.revokeObjectURL(prev)
    sourceForRecropRef.current = url
  }, [])

  const finalizarArquivo = useCallback(
    async (file: File) => {
      if (onFileReady) await onFileReady(file)

      if (!autoUpload) {
        onChange(URL.createObjectURL(file))
        return
      }

      if (!lawyerId) {
        setError('Faça login para salvar a foto.')
        return
      }

      setUploading(true)
      setProgress(25)
      const tick = window.setInterval(() => {
        setProgress((p) => (p == null || p >= 90 ? p : p + 10))
      }, 180)
      try {
        const result = await salvarSelfieAdvogado(supabase, lawyerId, file)
        if ('error' in result) {
          setError(result.error)
          return
        }
        setPreviewUrl(result.url)
        // Persiste path no form/DB; preview usa URL assinada.
        onChange(result.path)
        showToast('Foto atualizada', 'ok')
        setProgress(100)
      } finally {
        window.clearInterval(tick)
        setUploading(false)
        setProgress(null)
      }
    },
    [autoUpload, lawyerId, onChange, onFileReady, supabase],
  )

  const acceptFile = useCallback((file: File) => {
    if (!isImageFile(file) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) {
      setError('Envie JPG, PNG, WEBP ou HEIC.')
      return false
    }
    if (file.size > SELFIE_INPUT_MAX_BYTES) {
      setError('Arquivo muito grande (máximo 10 MB).')
      return false
    }
    setError(null)
    return true
  }, [])

  const handleFile = useCallback(
    async (file: File) => {
      setError(null)
      setUploading(true)
      setProgress(12)
      try {
        keepSource(URL.createObjectURL(file))
        const cropped = await recorteCircularCentralizado(file)
        const comprimido = await comprimirSelfie(cropped, { nome: 'selfie' })
        await finalizarArquivo(comprimido)
      } catch {
        setError('Não foi possível ler a imagem. Tente JPG ou PNG.')
        setUploading(false)
        setProgress(null)
      }
    },
    [finalizarArquivo, keepSource],
  )

  function onTirarSelfie(e?: React.MouseEvent) {
    e?.stopPropagation()
    if (isDispositivoMovel()) {
      cameraRef.current?.click()
      return
    }
    setWebcamOpen(true)
  }

  async function remover() {
    if (!confirm('Remover a foto de perfil?')) return
    setUploading(true)
    setError(null)
    const res = await removerSelfieAdvogado(supabase, lawyerId, value)
    setUploading(false)
    if (res.error) {
      setError(res.error)
      return
    }
    keepSource(null)
    onChange(null)
    showToast('Foto removida', 'ok')
  }

  function abrirRecorte() {
    const src = sourceForRecropRef.current || value
    if (src) setCropSrc(src)
  }

  return (
    <div className="space-y-2">
      <MediaDropCard
        labelSoltar="Solte para enviar a foto"
        hint="JPG, PNG, WEBP ou HEIC · até 10 MB · recorte circular automático"
        acceptAttr="image/jpeg,image/png,image/webp,image/heic,image/heif,image/*"
        acceptFile={acceptFile}
        onFile={handleFile}
        previewUrl={previewUrl}
        previewAlt="Foto de perfil"
        circularPreview
        uploading={uploading}
        progress={progress}
        error={error}
        isLight={isLight}
        compact={compact}
        actions={(open) =>
          value ? (
            <>
              <MediaActionButton disabled={uploading} onClick={open}>
                Trocar
              </MediaActionButton>
              <MediaActionButton disabled={uploading} onClick={abrirRecorte}>
                Recortar
              </MediaActionButton>
              <MediaActionButton danger disabled={uploading} onClick={() => void remover()}>
                Remover
              </MediaActionButton>
            </>
          ) : null
        }
        footer={
          <button
            type="button"
            disabled={uploading}
            onClick={onTirarSelfie}
            className="btn-gold flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium"
          >
            <Camera size={13} /> Tirar selfie
          </button>
        }
      />

      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="user"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f && acceptFile(f)) void handleFile(f)
        }}
      />

      <input
        ref={filePickerRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f && acceptFile(f)) void handleFile(f)
        }}
      />

      <SelfieCaptureModal
        open={webcamOpen}
        isLight={isLight}
        onCancel={() => setWebcamOpen(false)}
        onEscolherArquivo={() => {
          setWebcamOpen(false)
          filePickerRef.current?.click()
        }}
        onCaptured={(src) => {
          setWebcamOpen(false)
          keepSource(src)
          setCropSrc(src)
        }}
      />

      {cropSrc ? (
        <CircularCropModal
          open={Boolean(cropSrc)}
          imageSrc={cropSrc}
          isLight={isLight}
          onCancel={() => setCropSrc(null)}
          onConfirm={async (file) => {
            setCropSrc(null)
            await finalizarArquivo(file)
          }}
        />
      ) : null}
    </div>
  )
}
