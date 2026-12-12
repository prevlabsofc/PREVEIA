'use client'

import type { DiffParte } from '@/lib/editor/types'

type Props = {
  partes: DiffParte[]
}

/** Prévia texto plano: removido / adicionado / igual. */
export function DiffHighlight({ partes }: Props) {
  return (
    <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-md border border-black/10 bg-black/[0.03] p-3 text-xs leading-relaxed dark:border-white/10 dark:bg-white/[0.04]">
      {partes.map((p, i) => {
        if (p.tipo === 'igual') {
          return (
            <span key={i} className="text-black/60 dark:text-white/55">
              {p.texto}
              {'\n'}
            </span>
          )
        }
        if (p.tipo === 'removido') {
          return (
            <span
              key={i}
              className="bg-red-500/15 text-red-800 line-through dark:text-red-200"
            >
              {p.texto}
              {'\n'}
            </span>
          )
        }
        return (
          <span
            key={i}
            className="bg-emerald-500/20 text-emerald-900 dark:text-emerald-100"
          >
            {p.texto}
            {'\n'}
          </span>
        )
      })}
    </pre>
  )
}
