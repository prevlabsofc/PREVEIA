'use client'

import { Link2 } from 'lucide-react'
import { useDocumentoChat } from '@/components/ia/DocumentoChatContext'

type Props = {
  documentId: string
  trecho: string
  label?: string
  isLight?: boolean
}

/**
 * Trecho curto citado pela IA, com link para abrir no painel do documento.
 */
export function DocumentoTrechoCite({
  documentId,
  trecho,
  label,
  isLight = false,
}: Props) {
  const { abrir, destacarTrecho } = useDocumentoChat()
  const texto = (trecho || '').trim()
  if (!texto) return null

  return (
    <blockquote
      className="my-2 rounded-xl px-3 py-2.5 text-[13px] leading-relaxed"
      style={{
        background: isLight ? 'rgba(212,175,55,0.06)' : 'rgba(212,175,55,0.08)',
        borderLeft: '3px solid #D4AF37',
        color: isLight ? '#1E1E1E' : '#E8E4DA',
      }}
    >
      {label ? (
        <p className="text-[10px] font-bold tracking-widest mb-1" style={{ color: '#D4AF37' }}>
          {label}
        </p>
      ) : null}
      <p className="whitespace-pre-wrap m-0 opacity-90">
        {texto.length > 480 ? `${texto.slice(0, 480).trim()}…` : texto}
      </p>
      <button
        type="button"
        className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold"
        style={{ color: '#D4AF37' }}
        onClick={() => {
          abrir({ documentId, highlightTrecho: texto })
          destacarTrecho(texto)
        }}
      >
        <Link2 size={12} /> Ver no documento
      </button>
    </blockquote>
  )
}
