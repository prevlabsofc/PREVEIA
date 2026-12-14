'use client'

import dynamic from 'next/dynamic'
import { useParams } from 'next/navigation'

const DocumentoTelaCheia = dynamic(
  () =>
    import('@/components/documentos/DocumentoTelaCheia').then((m) => ({
      default: m.DocumentoTelaCheia,
    })),
  { ssr: false },
)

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
