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
  /** Feature 8: instrução de edição pelo chat (dispara prévia ao vivo). */
  instrucaoEdicao?: string | null
  /** .docx original em base64 (fidelidade ao aplicar ops). */
  docxBase64?: string | null
  modeloArquivoPath?: string | null
  /** Aba inicial ao abrir (ex.: alterações após tool editar_documento). */
  abaInicial?: 'documento' | 'alteracoes' | 'revisao' | null
}

type DocumentoChatContextValue = {
  aberto: DocumentoChatAberto | null
  abrir: (doc: DocumentoChatAberto) => void
  fechar: () => void
  destacarTrecho: (trecho: string | null) => void
  atualizarAberto: (patch: Partial<DocumentoChatAberto>) => void
  /** Abre o painel e inicia edição ao vivo com a instrução. */
  abrirParaEdicao: (
    doc: DocumentoChatAberto & { instrucaoEdicao: string },
  ) => void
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

  const abrirParaEdicao = useCallback(
    (doc: DocumentoChatAberto & { instrucaoEdicao: string }) => {
      if (!doc.documentId) return
      setAberto({
        ...doc,
        title: doc.title || 'Documento',
        abaInicial: 'alteracoes',
        instrucaoEdicao: doc.instrucaoEdicao,
      })
    },
    [],
  )

  const value = useMemo(
    () => ({
      aberto,
      abrir,
      fechar,
      destacarTrecho,
      atualizarAberto,
      abrirParaEdicao,
    }),
    [aberto, abrir, fechar, destacarTrecho, atualizarAberto, abrirParaEdicao],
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
      abrirParaEdicao: () => {},
    }
  }
  return ctx
}

export function useDocumentoChatOpcional(): DocumentoChatContextValue | null {
  return useContext(DocumentoChatContext)
}
