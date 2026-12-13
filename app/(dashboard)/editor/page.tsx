'use client'

import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { FileText } from 'lucide-react'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageTitle } from '@/components/ui/PageTitle'
import { DocumentoEditor } from '@/components/editor/DocumentoEditor'
import { useAuth } from '@/components/providers/AuthProvider'
import { createClientComponentClient } from '@/lib/supabase/client'

/**
 * Editor tipo Word (F1-08 / Prompt F).
 *
 * Query:
 * - ?id=<documents.id> — carrega content/title do documento
 *
 * Integrações pendentes (não tocar arquivos de outros agentes):
 * - Logo cabeçalho → Prompt C (TODO-INTEGRACAO no EditorCabecalho)
 * - Download / bloqueio → Prompt E / DownloadButtons
 * - Chat IA + cota → lib/ia + lib/planos/cota.ts
 */
export default function EditorPage() {
  return (
    <Suspense
      fallback={
        <PageContainer
          title={<PageTitle icon={FileText} accent="Editor" />}
          backFallback="/documentos"
          variant="app"
        >
          <p className="text-sm text-black/50 dark:text-white/45">Carregando…</p>
        </PageContainer>
      }
    >
      <EditorPageInner />
    </Suspense>
  )
}

function EditorPageInner() {
  const search = useSearchParams()
  const documentId = search.get('id')
  const { user, ready } = useAuth()
  const [titulo, setTitulo] = useState('Documento sem título')
  const [html, setHtml] = useState('<p></p>')
  const [officeId, setOfficeId] = useState<string | null>(null)
  const [loadingDoc, setLoadingDoc] = useState(Boolean(documentId))
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    if (!documentId) {
      setLoadingDoc(false)
      return
    }
    let cancelled = false
    ;(async () => {
      setLoadingDoc(true)
      setErro(null)
      const supabase = createClientComponentClient()
      const { data, error } = await supabase
        .from('documents')
        .select('id, title, content, office_id')
        .eq('id', documentId)
        .maybeSingle()
      if (cancelled) return
      if (error) {
        setErro(error.message)
      } else if (data) {
        setTitulo(data.title || 'Documento sem título')
        // content no Marple costuma ser texto/markdown; se já for HTML, TipTap aceita.
        const raw = data.content || '<p></p>'
        const looksHtml = /<\/?[a-z][\s\S]*>/i.test(raw)
        setHtml(
          looksHtml
            ? raw
            : `<p>${escapeHtml(raw).replace(/\n/g, '</p><p>')}</p>`,
        )
        setOfficeId(data.office_id)
      } else {
        setErro('Documento não encontrado.')
      }
      setLoadingDoc(false)
    })()
    return () => {
      cancelled = true
    }
  }, [documentId])

  return (
    <PageContainer
      title={<PageTitle icon={FileText} accent="Editor" />}
      subtitle="Abra um .docx ou edite o documento. Edição manual não consome cota."
      backFallback="/documentos"
      variant="app"
    >
      {!ready || loadingDoc ? (
        <p className="text-sm text-black/50 dark:text-white/45">Carregando…</p>
      ) : (
        <>
          {erro && (
            <p className="mb-3 text-sm text-amber-800 dark:text-amber-200">
              {erro}
            </p>
          )}
          <DocumentoEditor
            documentId={documentId}
            lawyerId={user?.id ?? null}
            officeId={officeId}
            tituloInicial={titulo}
            htmlInicial={html}
            // TODO-INTEGRACAO Prompt C: passar logoUrl real do escritório/advogado
            logoUrl={null}
          />
        </>
      )}
    </PageContainer>
  )
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}
