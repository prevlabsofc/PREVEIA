'use client'

import { useEffect, useState } from 'react'
import { Download, ExternalLink, FileText, Loader2, X } from 'lucide-react'
import { AVISO_RESPONSABILIDADE_IA } from '@/lib/documento-revisao'

type Props = {
  open: boolean
  fileName: string
  /** URL do blob PDF (object URL). */
  pdfUrl: string | null
  gerando: boolean
  baixando: boolean
  /** Erro fatal do preview PDF (bloqueia iframe). */
  erro?: string | null
  /** Erro do Word — banner sem ocultar o PDF. */
  erroDocx?: string | null
  onBaixarPdf: () => void
  onBaixarDocx: () => void
  onClose: () => void
}

/**
 * Preview em tela cheia do PDF gerado (iframe + blob URL)
 * antes do download — scroll nativo entre páginas no viewer do browser.
 */
export function ModalVisualizarPeticao({
  open,
  fileName,
  pdfUrl,
  gerando,
  baixando,
  erro,
  erroDocx,
  onBaixarPdf,
  onBaixarDocx,
  onClose,
}: Props) {
  const [previaBloqueada, setPreviaBloqueada] = useState(false)

  useEffect(() => {
    if (!open) {
      setPreviaBloqueada(false)
      return
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])

  useEffect(() => {
    if (!open || !pdfUrl) return
    setPreviaBloqueada(false)
    const onCsp = (e: SecurityPolicyViolationEvent) => {
      const dir = `${e.violatedDirective || ''} ${e.effectiveDirective || ''}`
      if (!dir.includes('frame-src') && !dir.includes('child-src') && !dir.includes('object-src')) {
        return
      }
      const blocked = e.blockedURI || ''
      if (blocked && !blocked.startsWith('blob:')) return
      setPreviaBloqueada(true)
    }
    document.addEventListener('securitypolicyviolation', onCsp)
    return () => document.removeEventListener('securitypolicyviolation', onCsp)
  }, [open, pdfUrl])

  if (!open) return null

  const busy = gerando || baixando
  const falhaPrevia = Boolean((erro || previaBloqueada) && !gerando)
  const msgPrevia = erro?.trim() || 'Não foi possível exibir a prévia'

  return (
    <div
      className="fixed inset-0 z-[90] flex flex-col"
      style={{ background: '#0c0c0a' }}
      role="dialog"
      aria-modal="true"
      aria-label="Visualizar documento"
    >
      <header
        className="flex items-center gap-3 px-4 py-3 flex-shrink-0 flex-wrap"
        style={{
          borderBottom: '1px solid rgba(212,175,55,0.2)',
          background: '#12120e',
        }}
      >
        <FileText size={18} color="#D4AF37" className="flex-shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="text-sm font-bold truncate" style={{ color: '#eee' }}>
            Visualizar documento
          </div>
          <div className="text-[11px] truncate" style={{ color: '#888' }}>
            {fileName}.pdf
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <p
            className="text-[10px] max-w-[220px] leading-snug hidden sm:block"
            style={{ color: '#888' }}
            title={AVISO_RESPONSABILIDADE_IA}
          >
            {AVISO_RESPONSABILIDADE_IA}
          </p>
          <button
            type="button"
            onClick={onBaixarPdf}
            disabled={busy || !pdfUrl}
            className="px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
            style={{
              background: 'linear-gradient(135deg,#D4AF37,#F0D060)',
              color: '#000',
            }}
          >
            {baixando ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
            Baixar PDF
          </button>
          <button
            type="button"
            onClick={onBaixarDocx}
            disabled={busy}
            className="px-3 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
            style={{ border: '1px solid rgba(59,130,246,0.4)', color: '#3B82F6' }}
          >
            {baixando ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
            Baixar em Word (.docx)
          </button>
          <button
            type="button"
            onClick={onClose}
            disabled={gerando}
            className="px-3 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
            style={{ border: '1px solid rgba(255,255,255,0.15)', color: '#aaa' }}
            aria-label="Fechar"
          >
            <X size={14} />
            Fechar
          </button>
        </div>
      </header>

      {erroDocx && !gerando ? (
        <div
          className="px-4 py-2 text-xs flex-shrink-0"
          style={{ background: 'rgba(239,68,68,0.15)', color: '#FCA5A5', borderBottom: '1px solid rgba(239,68,68,0.35)' }}
          role="alert"
        >
          {erroDocx}
        </div>
      ) : null}

      <div className="flex-1 min-h-0 relative" style={{ background: '#1a1a16' }}>
        {gerando && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3">
            <Loader2 size={32} className="animate-spin" color="#D4AF37" />
            <p className="text-sm" style={{ color: '#bbb' }}>
              Gerando preview do PDF…
            </p>
          </div>
        )}

        {falhaPrevia && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 p-6 text-center">
            <p className="text-sm" style={{ color: '#EF4444' }}>
              {msgPrevia}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={onBaixarPdf}
                disabled={busy || !pdfUrl}
                className="px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                style={{
                  background: 'linear-gradient(135deg,#D4AF37,#F0D060)',
                  color: '#000',
                }}
              >
                {baixando ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
                Baixar PDF
              </button>
              <button
                type="button"
                onClick={() => {
                  if (pdfUrl) window.open(pdfUrl, '_blank', 'noopener,noreferrer')
                }}
                disabled={!pdfUrl}
                className="px-3 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
                style={{ border: '1px solid rgba(255,255,255,0.2)', color: '#ddd' }}
              >
                <ExternalLink size={13} />
                Abrir em nova aba
              </button>
            </div>
          </div>
        )}

        {pdfUrl && !falhaPrevia && (
          <iframe
            title={`Preview — ${fileName}`}
            src={pdfUrl}
            className="w-full h-full border-0"
            style={{ background: '#525659' }}
          />
        )}
      </div>
    </div>
  )
}
