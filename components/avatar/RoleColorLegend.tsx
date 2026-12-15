'use client'

import {
  parecePapelSocioFundador,
  rotuloPapel,
} from '@/lib/papeis/rotulos'
import {
  COR_CARGO_DONO,
  COR_CARGO_SEM,
  NOME_CARGO_DONO,
  NOME_CARGO_SEM,
} from '@/lib/role-color'

export type RoleLegendItem = {
  id?: string
  nome: string
  cor: string
}

type Props = {
  roles: RoleLegendItem[]
  isLight: boolean
  /** Inclui linha fixa do dono (dourado), se ainda não houver nos roles. */
  includeOwner?: boolean
  /** Inclui “Sem cargo” em cinza. */
  includeSemCargo?: boolean
  className?: string
  title?: string
}

/**
 * Legenda das cores de cargo (Equipe / Institucional > Cargos).
 */
export function RoleColorLegend({
  roles,
  isLight,
  includeOwner = true,
  includeSemCargo = true,
  className = '',
  title = 'Legenda das cores',
}: Props) {
  const muted = isLight ? '#6B7280' : '#9ca3af'
  const text = isLight ? '#374151' : '#d1d5db'

  const items: RoleLegendItem[] = []
  const seen = new Set<string>()

  if (includeOwner) {
    const already = roles.some(
      (r) =>
        r.cor?.toLowerCase() === COR_CARGO_DONO.toLowerCase() &&
        parecePapelSocioFundador(r.nome),
    )
    if (!already) {
      items.push({ id: 'owner', nome: NOME_CARGO_DONO, cor: COR_CARGO_DONO })
      seen.add(NOME_CARGO_DONO.toLowerCase())
    }
  }

  for (const r of roles) {
    const nomeExib = rotuloPapel(r.nome) || r.nome
    const key = `${nomeExib}|${r.cor}`.toLowerCase()
    if (seen.has(key) || seen.has(nomeExib.toLowerCase())) continue
    seen.add(key)
    seen.add(nomeExib.toLowerCase())
    items.push({ ...r, nome: nomeExib })
  }

  if (includeSemCargo) {
    items.push({ id: 'sem', nome: NOME_CARGO_SEM, cor: COR_CARGO_SEM })
  }

  if (items.length === 0) return null

  return (
    <div className={className}>
      <div
        className="text-[10px] font-bold uppercase tracking-wide mb-2"
        style={{ color: muted }}
      >
        {title}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1.5">
        {items.map((item) => (
          <span
            key={item.id || `${item.nome}-${item.cor}`}
            className="inline-flex items-center gap-1.5 text-[11px]"
            style={{ color: text }}
          >
            <span
              className="inline-block rounded-full flex-shrink-0"
              style={{
                width: 10,
                height: 10,
                background: item.cor,
                boxShadow: `0 0 0 2px ${isLight ? '#FFFFFF' : '#14120C'}`,
              }}
              aria-hidden
            />
            {item.nome}
          </span>
        ))}
      </div>
    </div>
  )
}
