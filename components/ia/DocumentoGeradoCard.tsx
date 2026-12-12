'use client'

import {
  DocumentoChatCard,
  type DocumentoChatCardProps,
} from '@/components/ia/DocumentoChatCard'
import type { RevisaoStatus } from '@/lib/documento-revisao'

type Props = {
  documentId: string
  title?: string
  text?: string | null
  agentType?: string | null
  fileName?: string
  isLight?: boolean
  revisaoStatus?: RevisaoStatus | null
  clientName?: string | null
  onAvaliar?: () => void
}

/**
 * Compat: cartão de documento entregue no chat IA.
 * Implementação completa em DocumentoChatCard (prévia + Ver documento + downloads).
 */
export function DocumentoGeradoCard(props: Props) {
  const cardProps: DocumentoChatCardProps = {
    documentId: props.documentId,
    title: props.title,
    text: props.text,
    agentType: props.agentType,
    fileName: props.fileName,
    isLight: props.isLight,
    revisaoStatus: props.revisaoStatus,
    clientName: props.clientName,
    onAvaliar: props.onAvaliar,
  }
  return <DocumentoChatCard {...cardProps} />
}
