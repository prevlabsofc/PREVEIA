'use client'

import { useEffect, useRef } from 'react'
import { FileText, Link2, Maximize2, Trash2 } from 'lucide-react'
import { formatarNome, formatarTituloDocumento } from '@/lib/texto'

export type DocListRowDoc = {
  id: string
  title?: string
  type?: string
  agent_type?: string
  client_id?: string | null
  client_name?: string | null
  created_at: string
  status?: string | null
  is_exemplo?: boolean | null
}

function docTypeLabel(d: DocListRowDoc) {
  if (d.agent_type === 'contrato' || d.agent_type?.startsWith('contrato-honorarios')) {
    return formatarTituloDocumento(d.title) || 'Contrato'
  }
  if (d.agent_type === 'procuracao' || d.agent_type?.startsWith('procuracao')) {
    return formatarTituloDocumento(d.title) || 'Procuração'
  }
  return (
    formatarTituloDocumento(d.title) ||
    formatarTituloDocumento(d.agent_type) ||
    d.type ||
    'Petição'
  )
}

type Props = {
  doc: DocListRowDoc
  isLight: boolean
  arquivado: boolean
  /** Abre o modal de resumo rápido. */
  onResumo: (doc: DocListRowDoc) => void
  /** Vai para /documentos/[id]. */
  onAbrirPagina: (doc: DocListRowDoc) => void
  onPrefetch: (id: string) => void
  onVincular: (doc: DocListRowDoc, e: React.MouseEvent) => void
  onExcluir: (id: string, e: React.MouseEvent) => void
}

/**
 * Linha da lista Meus documentos.
 * - Clique na linha (título) → /documentos/[id]
 * - Botão dourado "Abrir documento" (~48px) → resumo; no modal o CTA vai a /documentos/[id]
 * - Texto de apoio: "Ver, editar e baixar"
 */
export function DocListRow({
  doc,
  isLight,
  arquivado,
  onResumo,
  onAbrirPagina,
  onPrefetch,
  onVincular,
  onExcluir,
}: Props) {
  const rowRef = useRef<HTMLDivElement | null>(null)
  const hasLinkedClient = Boolean(doc.client_id)
  const clientLabel = doc.client_name
    ? formatarNome(doc.client_name)
    : hasLinkedClient
      ? 'Cliente'
      : null
  const ehExemplo =
    Boolean(doc.is_exemplo) ||
    /^\[exemplo\]/i.test(String(doc.title || '').trim())

  useEffect(() => {
    const el = rowRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((en) => en.isIntersecting)) {
          onPrefetch(doc.id)
          io.disconnect()
        }
      },
      { rootMargin: '120px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [doc.id, onPrefetch])

  return (
    <div
      ref={rowRef}
      className="flex items-center gap-2 px-2.5 py-1.5 min-h-[52px] rounded-lg"
      style={{
        background: isLight ? 'rgba(0,0,0,0.02)' : 'rgba(255,255,255,0.03)',
        border: '1px solid rgba(255,255,255,0.06)',
      }}
      onMouseEnter={() => onPrefetch(doc.id)}
    >
      <button
        type="button"
        className="flex flex-1 min-w-0 items-center gap-2 overflow-hidden text-left rounded-md hover:bg-white/5 px-0.5 py-1"
        onClick={() => onAbrirPagina(doc)}
        onFocus={() => onPrefetch(doc.id)}
        title="Abrir documento"
      >
        <FileText size={14} color="#D4AF37" className="flex-shrink-0" />
        <span
          className="text-sm font-medium truncate"
          style={{ color: isLight ? '#1E1E1E' : '#fff' }}
        >
          {docTypeLabel(doc)}
        </span>
        <span
          className="text-[11px] truncate flex-shrink-0"
          style={{ color: isLight ? '#5E5E5E' : '#888' }}
        >
          {doc.agent_type || doc.type || 'Petição'}
          {doc.status ? ` · ${doc.status}` : ''}
          {' · '}
          {new Date(doc.created_at).toLocaleDateString('pt-BR')}
          {ehExemplo ? ' · Exemplo' : ''}
          {arquivado ? ' · Arquivado' : ''}
          {!hasLinkedClient ? ' · Sem cliente' : clientLabel ? ` · ${clientLabel}` : ''}
        </span>
      </button>
      {!hasLinkedClient && (
        <button
          type="button"
          onClick={(e) => onVincular(doc, e)}
          className="p-1.5 rounded-md flex-shrink-0 hover:bg-[rgba(212,175,55,0.08)]"
          style={{ color: '#D4AF37' }}
          title="Vincular cliente"
        >
          <Link2 size={14} />
        </button>
      )}
      <div className="flex flex-col items-stretch flex-shrink-0">
        <button
          type="button"
          data-testid="btn-abrir-documento"
          onClick={() => onResumo(doc)}
          className="inline-flex items-center justify-center gap-2 px-4 rounded-xl text-sm font-bold hover:opacity-90"
          style={{
            background: '#D4AF37',
            color: '#18213A',
            height: 48,
            minWidth: 160,
          }}
          title="Abrir documento"
        >
          <Maximize2 size={16} />
          Abrir documento
        </button>
        <span
          className="text-[10px] text-center mt-0.5 leading-tight"
          style={{ color: isLight ? '#6B7280' : '#888' }}
        >
          Ver, editar e baixar
        </span>
      </div>
      <button
        type="button"
        onClick={(e) => onExcluir(doc.id, e)}
        className="p-1.5 rounded-md flex-shrink-0 hover:bg-red-500/10"
        style={{ color: '#EF4444' }}
        title="Excluir"
      >
        <Trash2 size={14} />
      </button>
    </div>
  )
}
