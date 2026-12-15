'use client'

import { Fragment, useMemo, type ReactNode } from 'react'
import { MarkdownMessage } from '@/components/MarkdownMessage'
import { DocumentoChatCard } from '@/components/ia/DocumentoChatCard'
import { DocumentoTrechoCite } from '@/components/ia/DocumentoTrechoCite'
import {
  encontrarCitesNoTexto,
  pareceDocumentoCorrido,
} from '@/lib/documento-chat'

type Props = {
  content: string
  isLight?: boolean
  streaming?: boolean
  /** documentId da memória da conversa — se a bolha for dump longo, vira cartão. */
  documentIdMemoria?: string | null
  agentType?: string | null
  clientName?: string | null
}

/**
 * Renderiza resposta do assistente:
 * - citações [[doc-cite:...]] viram trechos curtos com link ao painel;
 * - dump longo de peça (sem cite) vira cartão se houver documentId.
 */
export function AssistantMessageWithDocs({
  content,
  isLight = false,
  streaming = false,
  documentIdMemoria = null,
  agentType = null,
  clientName = null,
}: Props) {
  const cites = useMemo(() => encontrarCitesNoTexto(content), [content])

  if (cites.length > 0) {
    const parts: ReactNode[] = []
    let cursor = 0
    cites.forEach((c, i) => {
      if (c.index > cursor) {
        const slice = content.slice(cursor, c.index)
        if (slice.trim()) {
          parts.push(
            <MarkdownMessage
              key={`md-${i}`}
              content={slice}
              isLight={isLight}
              streaming={false}
              fontes
              agentType={agentType}
            />,
          )
        }
      }
      parts.push(
        <DocumentoTrechoCite
          key={`cite-${i}-${c.documentId}`}
          documentId={c.documentId}
          trecho={c.trecho}
          label={c.label}
          isLight={isLight}
        />,
      )
      cursor = c.index + c.length
    })
    if (cursor < content.length) {
      const slice = content.slice(cursor)
      if (slice.trim()) {
        parts.push(
          <MarkdownMessage
            key="md-tail"
            content={slice}
            isLight={isLight}
            streaming={streaming}
            fontes
            agentType={agentType}
          />,
        )
      }
    }
    return <div className="space-y-2">{parts.map((p, i) => <Fragment key={i}>{p}</Fragment>)}</div>
  }

  if (!streaming && documentIdMemoria && pareceDocumentoCorrido(content)) {
    return (
      <DocumentoChatCard
        documentId={documentIdMemoria}
        title="Documento"
        text={content}
        agentType={agentType}
        clientName={clientName}
        isLight={isLight}
      />
    )
  }

  return (
    <MarkdownMessage
      content={content}
      isLight={isLight}
      streaming={streaming}
      fontes
      agentType={agentType}
    />
  )
}
