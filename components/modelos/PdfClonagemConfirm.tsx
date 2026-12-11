'use client'

/**
 * Ao anexar PDF pedindo clonagem: mensagem + [Enviar DOCX] [Continuar com o PDF].
 */

import { AlertTriangle } from 'lucide-react'
import { AVISO_PDF_FIDELIDADE } from '@/lib/modelos-pessoais/client'

type Props = {
  open: boolean
  fileName?: string
  isLight?: boolean
  onEnviarDocx: () => void
  onContinuarPdf: () => void
  onCancel?: () => void
}

export function PdfClonagemConfirm({
  open,
  fileName,
  isLight,
  onEnviarDocx,
  onContinuarPdf,
  onCancel,
}: Props) {
  if (!open) return null
  const bg = isLight ? '#fff' : '#141820'
  const text = isLight ? '#1E1E1E' : '#fff'
  const sec = isLight ? '#5E5E5E' : '#9ca3af'

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.55)' }}
      onClick={onCancel}
    >
      <div
        className="w-full max-w-md rounded-2xl p-5 space-y-4"
        style={{ background: bg, border: '1px solid rgba(245,158,11,0.35)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex gap-2 items-start">
          <AlertTriangle size={18} color="#F59E0B" className="mt-0.5 flex-shrink-0" />
          <div>
            <p className="text-sm font-semibold" style={{ color: text }}>
              {AVISO_PDF_FIDELIDADE}
            </p>
            {fileName ? (
              <p className="text-xs mt-1" style={{ color: sec }}>
                Arquivo: {fileName}
              </p>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn-gold px-4 py-2 rounded-xl text-sm font-bold"
            onClick={onEnviarDocx}
          >
            Enviar DOCX
          </button>
          <button
            type="button"
            className="px-4 py-2 rounded-xl text-sm font-semibold"
            style={{
              border: '1px solid rgba(245,158,11,0.45)',
              color: '#F59E0B',
            }}
            onClick={onContinuarPdf}
          >
            Continuar com o PDF
          </button>
        </div>
      </div>
    </div>
  )
}
