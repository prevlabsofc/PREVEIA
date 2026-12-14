'use client'

import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts'

const COLORS = ['#D9A21B', '#18213A', '#8B7355', '#C4A574']

export type StatusSlice = { nome: string; qtd: number }

type Props = {
  data: StatusSlice[]
  isLight: boolean
  className?: string
}

export function PeticoesStatusDonut({ data, isLight, className }: Props) {
  const total = data.reduce((s, d) => s + d.qtd, 0)
  const title = isLight ? '#18213A' : '#F5F0E6'
  const muted = isLight ? '#6B6457' : '#9CA3AF'
  const bg = isLight ? '#FFFFFF' : '#16181D'
  const border = isLight ? '#EADFC4' : 'rgba(255,255,255,0.07)'

  return (
    <div
      className={`rounded-2xl p-4 h-full ${className || ''}`}
      style={{
        background: bg,
        border: `1px solid ${border}`,
        boxShadow: isLight
          ? '0 1px 2px rgba(24, 33, 58, 0.04)'
          : '0 1px 3px rgba(0, 0, 0, 0.22)',
      }}
    >
      <h3
        className="text-[10px] font-bold tracking-[0.14em] uppercase mb-2"
        style={{ color: muted }}
      >
        Petições por status
      </h3>
      {total === 0 ? (
        <div className="h-[140px] flex items-center justify-center text-xs" style={{ color: muted }}>
          Sem petições ainda
        </div>
      ) : (
        <div className="flex items-center gap-3">
          <div className="w-[120px] h-[120px] flex-shrink-0 relative">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data}
                  dataKey="qtd"
                  nameKey="nome"
                  cx="50%"
                  cy="50%"
                  innerRadius={34}
                  outerRadius={52}
                  paddingAngle={2}
                  strokeWidth={0}
                >
                  {data.map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    background: isLight ? '#fff' : '#141410',
                    border: `1px solid ${border}`,
                    borderRadius: 10,
                    fontSize: 11,
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div
              className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none"
              aria-hidden
            >
              <span className="text-lg font-extrabold tabular-nums" style={{ color: title }}>
                {total}
              </span>
              <span className="text-[9px] uppercase tracking-wider" style={{ color: muted }}>
                total
              </span>
            </div>
          </div>
          <ul className="flex-1 min-w-[5.5rem] space-y-1.5">
            {data.map((s, i) => (
              <li key={s.nome} className="flex items-center gap-2 text-[11px] min-w-0">
                <span
                  className="w-2 h-2 rounded-full flex-shrink-0"
                  style={{ background: COLORS[i % COLORS.length] }}
                />
                <span
                  className="flex-1 min-w-0 whitespace-nowrap truncate leading-tight"
                  style={{ color: muted, wordBreak: 'keep-all', overflowWrap: 'normal' }}
                  title={s.nome}
                >
                  {s.nome}
                </span>
                <span className="font-bold tabular-nums flex-shrink-0" style={{ color: title }}>
                  {s.qtd}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

/** Agrupa petições em status simples a partir dos docs do dashboard.
 *  Coluna `qualidade_pendente` NÃO existe em produção — usa form_data/status/content. */
export function agruparPeticoesPorStatus(
  docs: Array<{
    content?: string | null
    status?: string | null
    form_data?: Record<string, unknown> | null
  }>,
): StatusSlice[] {
  let prontas = 0
  let revisao = 0
  let rascunhos = 0
  for (const d of docs) {
    const qualidadeForm =
      d.form_data != null &&
      typeof d.form_data === 'object' &&
      d.form_data.qualidade_pendente === true
    if (qualidadeForm) {
      revisao += 1
      continue
    }
    const hasContent =
      d.content != null && String(d.content).trim().length >= 40
    const parecePronto =
      hasContent ||
      d.status === 'generated' ||
      d.status === 'uploaded' ||
      d.status === 'extracted'
    if (parecePronto) prontas += 1
    else rascunhos += 1
  }
  return [
    { nome: 'Prontas', qtd: prontas },
    { nome: 'Em revisão', qtd: revisao },
    { nome: 'Rascunhos', qtd: rascunhos },
  ].filter((s) => s.qtd > 0)
}
