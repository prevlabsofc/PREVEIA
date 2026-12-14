'use client'

import { useParams } from 'next/navigation'
import { DocumentoTelaCheia } from '@/components/documentos/DocumentoTelaCheia'

export default function DocumentoPorIdPage() {
  const params = useParams()
  const raw = params?.id
  const id =
    typeof raw === 'string' ? raw : Array.isArray(raw) ? raw[0] : ''

  if (!id) {
    return (
      <p className="p-6 text-sm" style={{ color: '#888' }}>
        Documento inválido.
      </p>
    )
  }

  return <DocumentoTelaCheia documentId={id} />
}
