'use client'

import { useCallback, useEffect, useState } from 'react'
import { FileText, Loader2 } from 'lucide-react'
import { createBrowserClient } from '@supabase/ssr'
import { DownloadButtons } from '@/components/DownloadButtons'
import { PeticaoChatCard } from '@/components/ia/peticao/PeticaoChatCard'
import {
  normalizarRevisaoStatus,
  type RevisaoStatus,
} from '@/lib/documento-revisao'
import type { Database } from '@/lib/supabase/database.types'

type Props = {
  documentId: string
  title?: string
  /** Texto já conhecido (ex.: petição acabou de ser gerada). */
  text?: string | null
  agentType?: string | null
  fileName?: string
  isLight?: boolean
  /** Status inicial; se omitido, busca no banco. */
  revisaoStatus?: RevisaoStatus | null
}

/**
 * Cartão de documento entregue no chat IA Geral:
 * botões "Baixar .docx" e "Baixar PDF" respeitando bloqueio de revisão.
 */
export function DocumentoGeradoCard({
  documentId,
  title = 'Documento gerado',
  text: textProp,
  agentType = null,
  fileName,
  isLight = false,
  revisaoStatus: statusProp = null,
}: Props) {
  const [text, setText] = useState(textProp || '')
  const [revisaoStatus, setRevisaoStatus] = useState<RevisaoStatus | null>(
    statusProp ?? (textProp ? 'em_revisao' : null),
  )
  const [loading, setLoading] = useState(!textProp)
  const [erro, setErro] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    setLoading(true)
    setErro(null)
    try {
      const supabase = createBrowserClient<Database>(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      )
      const { data, error } = await supabase
        .from('documents')
        .select('title, content, agent_type, revisao_status')
        .eq('id', documentId)
        .maybeSingle()

      if (error) {
        if (/revisao_status/i.test(error.message)) {
          const fb = await supabase
            .from('documents')
            .select('title, content, agent_type')
            .eq('id', documentId)
            .maybeSingle()
          if (fb.error || !fb.data) {
            setErro('Não foi possível carregar o documento.')
            return
          }
          if (!textProp) setText(String(fb.data.content || ''))
          setRevisaoStatus('revisado')
          return
        }
        setErro('Não foi possível carregar o documento.')
        return
      }
      if (!data) {
        setErro('Documento não encontrado.')
        return
      }
      if (!textProp) setText(String(data.content || ''))
      setRevisaoStatus(normalizarRevisaoStatus(data.revisao_status) || 'revisado')
    } catch {
      setErro('Falha ao carregar o documento.')
    } finally {
      setLoading(false)
    }
  }, [documentId, textProp])

  useEffect(() => {
    if (statusProp) setRevisaoStatus(statusProp)
  }, [statusProp])

  useEffect(() => {
    if (textProp) {
      setText(textProp)
      setLoading(false)
      if (!statusProp) setRevisaoStatus('em_revisao')
      return
    }
    void carregar()
  }, [textProp, statusProp, carregar])

  useEffect(() => {
    if (
      revisaoStatus !== 'pendente' &&
      revisaoStatus !== 'em_revisao'
    ) {
      return
    }
    const id = window.setInterval(() => {
      void carregar()
    }, 2500)
    return () => window.clearInterval(id)
  }, [revisaoStatus, carregar])

  const nomeArquivo =
    fileName ||
    (title || 'documento').replace(/\s+/g, '-').toLowerCase().slice(0, 60)

  return (
    <PeticaoChatCard isLight={isLight} title={title} done>
      {loading ? (
        <p className="text-xs flex items-center gap-1.5" style={{ color: '#888' }}>
          <Loader2 size={12} className="animate-spin" /> Preparando download…
        </p>
      ) : null}
      {erro ? (
        <p className="text-xs" style={{ color: '#ef4444' }}>
          {erro}
        </p>
      ) : null}
      {!loading && text ? (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <FileText size={14} color="#D4AF37" className="flex-shrink-0" />
          <DownloadButtons
            text={text}
            fileName={nomeArquivo}
            agentType={agentType}
            documentId={documentId}
            revisaoStatus={revisaoStatus}
            onTentarDeNovo={() => {
              void fetch('/api/revisao-documento', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ documentId }),
              }).then(() => {
                setRevisaoStatus('em_revisao')
                void carregar()
              })
            }}
            pedirConfirmacaoDados={false}
            previewFirst={false}
            labelPdf="Baixar PDF"
            labelDocx="Baixar .docx"
          />
        </div>
      ) : null}
    </PeticaoChatCard>
  )
}
