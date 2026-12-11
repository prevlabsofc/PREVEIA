'use client'

import { useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Camera, FolderOpen, Loader2, Upload } from 'lucide-react'
import { showToast } from '@/lib/ui/toast'
import { isDispositivoMovel } from '@/lib/selfie/dispositivo'
import {
  removerSelfieAdvogado,
  salvarSelfieAdvogado,
} from '@/lib/selfie/upload'
import { CircularCropModal } from '@/components/selfie/CircularCropModal'
import { SelfieCaptureModal } from '@/components/selfie/SelfieCaptureModal'

type Props = {
  lawyerId: string
  supabase: SupabaseClient
  value?: string | null
  isLight?: boolean
  /** Compacto para pop-ups. */
  compact?: boolean
  onChange: (url: string | null) => void
  /** Se false, só devolve o arquivo processado via onFileReady (sem upload). Default true. */
  autoUpload?: boolean
  onFileReady?: (file: File) => void | Promise<void>
}

/**
 * Campo de foto de perfil do advogado:
 * Arrastar · Escolher arquivo · Tirar selfie
 * (mobile: câmera frontal; desktop: webcam + crop circular).
 * Logo do escritório NÃO usa este componente.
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
  const [drag, setDrag] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [cropSrc, setCropSrc] = useState<string | null>(null)
  const [webcamOpen, setWebcamOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const cameraRef = useRef<HTMLInputElement>(null)

  const muted = isLight ? '#6B7280' : '#888'
  const title = isLight ? '#1E1E1E' : '#fff'

  function abrirArquivoLocal(file: File | undefined | null) {
    if (!file) return
    if (!file.type.startsWith('image/') && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) {
      showToast('Envie uma imagem (JPG, PNG ou WEBP).')
      return
    }
    if (file.size > 12 * 1024 * 1024) {
      showToast('Arquivo muito grande (máximo 12 MB antes do recorte).')
      return
    }
    const url = URL.createObjectURL(file)
    setCropSrc(url)
  }

  function onTirarSelfie() {
    if (isDispositivoMovel()) {
      cameraRef.current?.click()
      return
    }
    setWebcamOpen(true)
  }

  async function finalizarArquivo(file: File) {
    if (cropSrc?.startsWith('blob:')) URL.revokeObjectURL(cropSrc)
    setCropSrc(null)

    if (onFileReady) await onFileReady(file)

    if (!autoUpload) {
      const local = URL.createObjectURL(file)
      onChange(local)
      return
    }

    if (!lawyerId) {
      showToast('Faça login para salvar a selfie.')
      return
    }

    setUploading(true)
    const result = await salvarSelfieAdvogado(supabase, lawyerId, file)
    setUploading(false)
    if ('error' in result) {
      showToast('Erro ao enviar selfie: ' + result.error)
      return
    }
    onChange(result.url)
  }

  async function remover() {
    if (!confirm('Remover a foto de perfil?')) return
    setUploading(true)
    const res = await removerSelfieAdvogado(supabase, lawyerId, value)
    setUploading(false)
    if (res.error) {
      showToast('Erro ao remover: ' + res.error)
      return
    }
    onChange(null)
  }

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDrag(true)
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDrag(false)
          abrirArquivoLocal(e.dataTransfer.files?.[0])
        }}
        className="flex flex-col items-center justify-center rounded-2xl transition-all"
        style={{
          border: `1px dashed ${drag ? 'rgba(212,175,55,0.7)' : 'rgba(212,175,55,0.3)'}`,
          background: drag ? 'rgba(212,175,55,0.08)' : 'rgba(212,175,55,0.03)',
          minHeight: compact ? 120 : 140,
          padding: compact ? 12 : 16,
        }}
      >
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={value}
            alt="Foto de perfil"
            className="rounded-full object-cover mb-3"
            style={{ width: compact ? 72 : 96, height: compact ? 72 : 96 }}
          />
        ) : (
          <Upload size={compact ? 20 : 22} color="rgba(212,175,55,0.45)" className="mb-2" />
        )}

        <p className="text-xs mb-3 text-center" style={{ color: muted }}>
          {uploading
            ? 'Enviando…'
            : 'Arraste uma foto ou use uma das opções abaixo'}
        </p>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors"
            style={{
              color: title,
              border: '1px solid rgba(212,175,55,0.35)',
              background: isLight ? '#fff' : 'rgba(255,255,255,0.04)',
            }}
          >
            {uploading ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <FolderOpen size={13} color="#D4AF37" />
            )}
            Escolher arquivo
          </button>
          <button
            type="button"
            disabled={uploading}
            onClick={onTirarSelfie}
            className="btn-gold flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium"
          >
            <Camera size={13} /> Tirar selfie
          </button>
        </div>

        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            abrirArquivoLocal(f)
          }}
        />
        {/* Mobile: câmera frontal nativa */}
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="user"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            abrirArquivoLocal(f)
          }}
        />
      </div>

      {value ? (
        <button
          type="button"
          className="text-xs"
          style={{ color: muted }}
          disabled={uploading}
          onClick={() => void remover()}
        >
          Remover foto
        </button>
      ) : null}

      <SelfieCaptureModal
        open={webcamOpen}
        isLight={isLight}
        onCancel={() => setWebcamOpen(false)}
        onCaptured={(src) => {
          setWebcamOpen(false)
          setCropSrc(src)
        }}
      />

      {cropSrc ? (
        <CircularCropModal
          open={Boolean(cropSrc)}
          imageSrc={cropSrc}
          isLight={isLight}
          onCancel={() => {
            if (cropSrc.startsWith('blob:')) URL.revokeObjectURL(cropSrc)
            setCropSrc(null)
          }}
          onConfirm={(file) => void finalizarArquivo(file)}
        />
      ) : null}
    </div>
  )
}
