'use client'

import type { DiffParte } from '@/lib/editor/types'

type Props = {
  partes: DiffParte[]
}

/** Prévia texto plano: removido / adicionado / igual. Cores fixas (folha branca). */
export function DiffHighlight({ partes }: Props) {
  return (
    <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-md border border-black/10 bg-black/[0.03] p-3 text-xs leading-relaxed text-black">
      {partes.map((p, i) => {
        if (p.tipo === 'igual') {
          return (
            <span key={i} className="text-black/60">
              {p.texto}
              {'\n'}
            </span>
          )
        }
        if (p.tipo === 'removido') {
          return (
            <span key={i} className="bg-red-500/15 text-red-800 line-through">
              {p.texto}
              {'\n'}
            </span>
          )
        }
        return (
          <span key={i} className="bg-emerald-500/20 text-emerald-900">
            {p.texto}
            {'\n'}
          </span>
        )
      })}
    </pre>
  )
}
