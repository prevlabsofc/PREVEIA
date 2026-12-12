'use client'

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { RevisaoStatus } from '@/lib/documento-revisao'

export type DocumentoChatAberto = {
  documentId: string
  title?: string
  text?: string | null
  agentType?: string | null
  clientName?: string | null
  clientId?: string | null
  revisaoStatus?: RevisaoStatus | null
  highlightTrecho?: string | null
  estilo?: string | null
}

type DocumentoChatContextValue = {
  aberto: DocumentoChatAberto | null
  abrir: (doc: DocumentoChatAberto) => void
  fechar: () => void
  destacarTrecho: (trecho: string | null) => void
  atualizarAberto: (patch: Partial<DocumentoChatAberto>) => void
}

const DocumentoChatContext = createContext<DocumentoChatContextValue | null>(null)

export function DocumentoChatProvider({ children }: { children: ReactNode }) {
  const [aberto, setAberto] = useState<DocumentoChatAberto | null>(null)

  const abrir = useCallback((doc: DocumentoChatAberto) => {
    if (!doc.documentId) return
    setAberto({
      ...doc,
      title: doc.title || 'Documento',
    })
  }, [])

  const fechar = useCallback(() => setAberto(null), [])

  const destacarTrecho = useCallback((trecho: string | null) => {
    setAberto((prev) => (prev ? { ...prev, highlightTrecho: trecho } : prev))
  }, [])

  const atualizarAberto = useCallback((patch: Partial<DocumentoChatAberto>) => {
    setAberto((prev) => (prev ? { ...prev, ...patch } : prev))
  }, [])

  const value = useMemo(
    () => ({ aberto, abrir, fechar, destacarTrecho, atualizarAberto }),
    [aberto, abrir, fechar, destacarTrecho, atualizarAberto],
  )

  return (
    <DocumentoChatContext.Provider value={value}>
      {children}
    </DocumentoChatContext.Provider>
  )
}

export function useDocumentoChat(): DocumentoChatContextValue {
  const ctx = useContext(DocumentoChatContext)
  if (!ctx) {
    return {
      aberto: null,
      abrir: () => {},
      fechar: () => {},
      destacarTrecho: () => {},
      atualizarAberto: () => {},
    }
  }
  return ctx
}

export function useDocumentoChatOpcional(): DocumentoChatContextValue | null {
  return useContext(DocumentoChatContext)
}
