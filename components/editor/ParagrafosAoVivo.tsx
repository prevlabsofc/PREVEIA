'use client'

import { useEffect, useRef } from 'react'
import type { OpAplicadaLocal, ParagrafoDoc } from '@/lib/editor/paragrafo-ops'

type Props = {
  paragrafos: ParagrafoDoc[]
  ops: OpAplicadaLocal[]
  highlightOpId: string | null
  isLight?: boolean
  /** Edição manual — sem cota. */
  onTextoParagrafoChange?: (id: string, texto: string) => void
  readOnly?: boolean
}

/**
 * Prévia estilo Word por parágrafo, com highlight amarelo no trecho
 * alterado e texto antigo riscado no hover.
 */
export function ParagrafosAoVivo({
  paragrafos,
  ops,
  highlightOpId,
  isLight = false,
  onTextoParagrafoChange,
  readOnly = false,
}: Props) {
  const refs = useRef<Map<string, HTMLElement>>(new Map())

  const opPorParagrafo = new Map<string, OpAplicadaLocal>()
  for (const o of ops) {
    if (o.status === 'recusada') continue
    if (o.op === 'insert_after') {
      // Destaca o parágrafo inserido (índice destino) se conhecido
      const dest = paragrafos[o.indiceDestino ?? -1]
      if (dest) opPorParagrafo.set(dest.id, o)
      continue
    }
    opPorParagrafo.set(o.id, o)
  }

  useEffect(() => {
    if (!highlightOpId) return
    const op = ops.find((o) => o.opId === highlightOpId)
    if (!op) return
    let elId = op.id
    if (op.op === 'insert_after' && op.indiceDestino != null) {
      elId = paragrafos[op.indiceDestino]?.id || op.id
    }
    const el = refs.current.get(elId)
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [highlightOpId, ops, paragrafos])

  return (
    <div className="space-y-1 px-4 py-3">
      {paragrafos.map((p) => {
        const op = opPorParagrafo.get(p.id)
        const ativo =
          op &&
          (op.status === 'pendente' ||
            op.status === 'aceita' ||
            op.status === 'streaming')
        const highlight = ativo && op?.opId === highlightOpId
        const antigo = op?.textoAntes

        return (
          <div
            key={p.id}
            ref={(el) => {
              if (el) refs.current.set(p.id, el)
              else refs.current.delete(p.id)
            }}
            data-paragrafo-id={p.id}
            className="group relative rounded-md px-2 py-1.5 transition-colors"
            style={{
              background: ativo
                ? highlight
                  ? 'rgba(250,204,21,0.28)'
                  : 'rgba(250,204,21,0.14)'
                : 'transparent',
              outline: highlight ? '1px solid rgba(212,175,55,0.55)' : undefined,
            }}
          >
            {ativo && antigo != null && antigo !== p.texto ? (
              <p
                className="mb-1 text-[11px] leading-snug line-through opacity-0 group-hover:opacity-100 transition-opacity"
                style={{ color: isLight ? '#991b1b' : '#fca5a5' }}
                aria-hidden
              >
                {antigo || '∅'}
              </p>
            ) : null}
            {readOnly || !onTextoParagrafoChange ? (
              <p
                className="text-[14px] leading-relaxed whitespace-pre-wrap min-h-[1.25em]"
                style={{ color: isLight ? '#1E1E1E' : '#F5F0E6' }}
              >
                {p.texto || '\u00A0'}
              </p>
            ) : (
              <textarea
                value={p.texto}
                onChange={(e) => onTextoParagrafoChange(p.id, e.target.value)}
                rows={Math.min(8, Math.max(1, p.texto.split('\n').length))}
                className="w-full resize-y bg-transparent text-[14px] leading-relaxed outline-none"
                style={{ color: isLight ? '#1E1E1E' : '#F5F0E6' }}
                aria-label={`Parágrafo ${p.id}`}
              />
            )}
            {p.complexo ? (
              <span
                className="absolute top-1 right-1 text-[9px] font-bold px-1 rounded"
                style={{
                  background: 'rgba(245,158,11,0.15)',
                  color: '#F59E0B',
                }}
                title="Pode conter imagem/forma/tabela"
              >
                complexo
              </span>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}
