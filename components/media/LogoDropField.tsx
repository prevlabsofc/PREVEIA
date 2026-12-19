'use client'

import { useCallback, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Image as ImageIcon } from 'lucide-react'
import { showToast } from '@/lib/ui/toast'
import { isImageFile, LOGO_MAX_BYTES } from '@/lib/media/image-process'
import {
  removerLogoAdvogado,
  salvarLogoAdvogado,
  salvarLogoEscritorio,
} from '@/lib/media/logo-upload'
import { salvarEscritorioRpc } from '@/lib/salvar-escritorio'
import { MediaActionButton, MediaDropCard } from '@/components/media/MediaDropCard'

type Props = {
  supabase: SupabaseClient
  value?: string | null
  onChange: (url: string | null) => void
  /** Advogado: grava lawyers.logo_url. Escritório: offices.logo_url (ou só upload). */
  mode: 'lawyer' | 'office'
  lawyerId?: string
  officeId?: string
  /**
   * Só mode=lawyer (escritório autônomo): espelha a URL em offices.logo_url
   * para a resolução sidebar/petição (office → lawyer → Marple).
   */
  mirrorOfficeId?: string | null
  /** Se false, só faz upload e devolve URL (pai salva). Default true para lawyer; office default false se persist no helper. */
  autoPersist?: boolean
  isLight?: boolean
  compact?: boolean
  disabled?: boolean
  toastOk?: string
}

export function LogoDropField({
  supabase,
  value,
  onChange,
  mode,
  lawyerId,
  officeId,
  mirrorOfficeId,
  autoPersist = true,
  isLight,
  compact,
  disabled,
  toastOk = 'Logo atualizada',
}: Props) {
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [transparente, setTransparente] = useState(false)

  const acceptFile = useCallback((file: File) => {
    if (!isImageFile(file)) {
      setError('Use PNG, JPG, SVG ou WEBP.')
      return false
    }
    if (file.size > LOGO_MAX_BYTES) {
      setError('Arquivo muito grande (máximo 5 MB).')
      return false
    }
    setError(null)
    return true
  }, [])

  const handleFile = useCallback(
    async (file: File) => {
      if (disabled) return
      setError(null)
      setUploading(true)
      setProgress(20)

      const tick = window.setInterval(() => {
        setProgress((p) => (p == null || p >= 90 ? p : p + 8))
      }, 180)

      try {
        if (mode === 'lawyer') {
          if (!lawyerId) {
            setError('Faça login para salvar a logo.')
            return
          }
          const res = await salvarLogoAdvogado(supabase, lawyerId, file, {
            transparente,
            mirrorOfficeId,
            previousUrl: value,
          })
          if ('error' in res) {
            setError(res.error)
            // Aviso Marple já emitido em logo-upload (RLS/rede/servidor).
            return
          }
          onChange(res.url)
          if (mirrorOfficeId && typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('marple:escritorio-refresh'))
          }
          showToast(toastOk, 'ok')
        } else {
          if (!officeId) {
            setError('Escritório não identificado.')
            return
          }
          const res = await salvarLogoEscritorio(supabase, officeId, file, {
            transparente,
            persist: autoPersist,
            previousUrl: value,
          })
          if ('error' in res) {
            setError(res.error)
            return
          }
          onChange(res.url)
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('marple:escritorio-refresh'))
          }
          showToast(toastOk, 'ok')
        }
        setProgress(100)
      } finally {
        window.clearInterval(tick)
        setUploading(false)
        setProgress(null)
      }
    },
    [
      disabled,
      mode,
      lawyerId,
      officeId,
      supabase,
      transparente,
      autoPersist,
      mirrorOfficeId,
      onChange,
      toastOk,
      value,
    ],
  )

  async function remover() {
    if (disabled || uploading) return
    if (!confirm('Remover a logo?')) return
    setError(null)
    if (mode === 'lawyer' && lawyerId) {
      setUploading(true)
      const res = await removerLogoAdvogado(supabase, lawyerId, { mirrorOfficeId })
      setUploading(false)
      if (res.error) {
        setError(res.error)
        return
      }
      if (mirrorOfficeId && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('marple:escritorio-refresh'))
      }
    } else if (mode === 'office' && officeId && autoPersist) {
      setUploading(true)
      const { error: officeErr } = await salvarEscritorioRpc(supabase, { logo_url: null })
      setUploading(false)
      if (officeErr) {
        setError(officeErr)
        return
      }
    }
    onChange(null)
    showToast('Logo removida', 'ok')
  }

  return (
    <MediaDropCard
      labelSoltar="Solte para enviar a logo"
      hint="PNG, JPG, SVG ou WEBP · até 5 MB · arraste, clique ou cole"
      acceptAttr="image/png,image/jpeg,image/webp,image/svg+xml,.svg,.png,.jpg,.jpeg,.webp"
      acceptFile={acceptFile}
      onFile={handleFile}
      previewUrl={value}
      previewAlt="Logo"
      uploading={uploading}
      progress={progress}
      error={error}
      disabled={disabled}
      isLight={isLight}
      compact={compact}
      emptyIcon={<ImageIcon size={compact ? 20 : 24} color="rgba(212,175,55,0.5)" className="mb-2" />}
      actions={(open) =>
        value ? (
          <>
            <MediaActionButton disabled={uploading || disabled} onClick={open}>
              Trocar
            </MediaActionButton>
            <MediaActionButton danger disabled={uploading || disabled} onClick={() => void remover()}>
              Remover
            </MediaActionButton>
          </>
        ) : null
      }
      footer={
        <label
          className="flex items-center gap-2 text-xs cursor-pointer select-none"
          style={{ color: isLight ? '#5E5E5E' : '#999' }}
        >
          <input
            type="checkbox"
            checked={transparente}
            disabled={disabled || uploading}
            onChange={(e) => setTransparente(e.target.checked)}
            className="accent-[#D4AF37]"
          />
          Deixar fundo transparente
        </label>
      }
    />
  )
}
