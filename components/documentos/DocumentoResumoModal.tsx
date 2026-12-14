'use client'

import { Maximize2 } from 'lucide-react'
import { MarpleModalPortal } from '@/components/ui/MarpleModalPortal'
import { AVISO_RESPONSABILIDADE_IA } from '@/lib/documento-revisao'
import { formatarNome, formatarTituloDocumento } from '@/lib/texto'

export type DocumentoResumo = {
  id: string
  title?: string
  type?: string
  agent_type?: string
  client_id?: string | null
  client_name?: string | null
  created_at: string
  updated_at?: string | null
  status?: string | null
}

type Props = {
  doc: DocumentoResumo | null
  isLight: boolean
  onClose: () => void
  onAbrir: (doc: DocumentoResumo) => void
  onVincular?: (doc: DocumentoResumo) => void
}

function titulo(d: DocumentoResumo) {
  return (
    formatarTituloDocumento(d.title) ||
    formatarTituloDocumento(d.agent_type) ||
    d.type ||
    'Petição'
  )
}

/**
 * Modal de resumo rápido da lista de documentos.
 * Edição e visualização ficam em /documentos/[id].
 */
export function DocumentoResumoModal({
  doc,
  isLight,
  onClose,
  onAbrir,
  onVincular,
}: Props) {
  return (
    <MarpleModalPortal open={Boolean(doc)}>
      {doc ? (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center overflow-hidden p-4"
          style={{
            height: '100dvh',
            background: 'rgba(0,0,0,0.8)',
            backdropFilter: 'blur(8px)',
          }}
          data-modal-open="true"
          onClick={onClose}
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Resumo do documento"
            className="flex w-full max-w-lg flex-col overflow-hidden rounded-2xl"
            style={{
              background: isLight ? '#FFFFFF' : '#0A0A0A',
              border: '1px solid rgba(212,175,55,0.25)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="flex flex-col gap-4 px-5 py-5"
              style={{
                borderBottom: isLight
                  ? '1px solid #EDEDED'
                  : '1px solid rgba(255,255,255,0.08)',
              }}
            >
              <div className="min-w-0">
                <h2
                  className="text-base font-bold truncate"
                  style={{ color: isLight ? '#111' : '#fff' }}
                >
                  {titulo(doc)}
                </h2>
                <p className="text-xs mt-1.5" style={{ color: '#888' }}>
                  {doc.client_name
                    ? `Cliente: ${formatarNome(doc.client_name)}`
                    : 'Sem cliente vinculado'}
                  {!doc.client_id && doc.client_name ? ' (nome manual)' : ''}
                </p>
                <p className="text-xs mt-1" style={{ color: '#888' }}>
                  {doc.agent_type || doc.type || 'Petição'}
                  {doc.status ? ` · ${doc.status}` : ''}
                  {' · '}
                  {new Date(doc.created_at).toLocaleDateString('pt-BR')}
                  {doc.updated_at
                    ? ` · Atualizado ${new Date(doc.updated_at).toLocaleDateString('pt-BR')}`
                    : ''}
                </p>
                <p
                  className="text-[11px] mt-3 leading-snug"
                  style={{ color: isLight ? '#6B7280' : '#9CA3AF' }}
                  title={AVISO_RESPONSABILIDADE_IA}
                >
                  {AVISO_RESPONSABILIDADE_IA}
                </p>
              </div>

              <div className="flex flex-col items-stretch gap-1">
                <button
                  type="button"
                  data-testid="btn-tela-cheia-modal"
                  onClick={() => onAbrir(doc)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold shadow-sm hover:opacity-90"
                  style={{
                    background: '#D4AF37',
                    color: '#18213A',
                    height: 48,
                  }}
                  title="Abrir documento"
                >
                  <Maximize2 size={18} />
                  Abrir documento
                </button>
                <p
                  className="text-[10px] text-center leading-tight"
                  style={{ color: '#888' }}
                >
                  Ver, editar e baixar
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                {!doc.client_id && onVincular ? (
                  <button
                    type="button"
                    onClick={() => onVincular(doc)}
                    className="rounded-lg px-3 py-1.5 text-xs"
                    style={{
                      border: '1px solid rgba(212,175,55,0.3)',
                      color: '#D4AF37',
                    }}
                  >
                    Vincular cliente
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg px-3 py-1.5 text-xs font-medium"
                  style={{
                    border: '1px solid rgba(255,255,255,0.12)',
                    color: '#888',
                  }}
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </MarpleModalPortal>
  )
}
