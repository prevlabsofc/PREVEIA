'use client'

import {
  CAMPOS_IMPORT_LABELS,
  type CampoClienteImport,
  type MapeamentoColunas,
} from '@/lib/clientes-import/tipos'
import { rotuloSugestao } from '@/lib/clientes-import/mapping'

const CAMPOS = Object.keys(CAMPOS_IMPORT_LABELS) as CampoClienteImport[]

type Props = {
  headers: string[]
  mapping: MapeamentoColunas
  onChange: (next: MapeamentoColunas) => void
  isLight?: boolean
}

export function ClientImportMapping({ headers, mapping, onChange, isLight }: Props) {
  const muted = isLight ? '#555' : '#999'
  const border = isLight ? 'rgba(0,0,0,0.1)' : 'rgba(255,255,255,0.1)'
  const bg = isLight ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.04)'

  if (!headers.length) return null

  return (
    <div className="space-y-2 mb-4">
      <p className="text-xs font-semibold" style={{ color: '#D4AF37' }}>
        Conferir mapeamento de colunas
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {headers.map((h) => {
          const campo = mapping[h] || 'ignorar'
          return (
            <label
              key={h}
              className="flex flex-col gap-1 px-3 py-2 rounded-xl text-xs"
              style={{ background: bg, border: `1px solid ${border}` }}
            >
              <span style={{ color: muted }}>{rotuloSugestao(h, campo)}</span>
              <select
                value={campo}
                onChange={(e) =>
                  onChange({ ...mapping, [h]: e.target.value as CampoClienteImport })
                }
                className="input-glass px-2 py-1.5 text-xs rounded-lg"
                style={{ height: 34 }}
              >
                {CAMPOS.map((c) => (
                  <option key={c} value={c} style={{ background: '#111' }}>
                    {CAMPOS_IMPORT_LABELS[c]}
                  </option>
                ))}
              </select>
            </label>
          )
        })}
      </div>
    </div>
  )
}
