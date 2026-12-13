'use client'

import { AUDITORIA_LGPD_ITENS, type SituacaoLgpd } from '@/lib/lgpd/auditoria-status'

const COR: Record<SituacaoLgpd, string> = {
  ok: '#34D399',
  parcial: '#FBBF24',
  falta: '#F87171',
}

export function AdminLgpdStatus({ isLight }: { isLight: boolean }) {
  const title = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#5E5E5E' : '#888'
  const card = isLight ? '#fff' : 'rgba(255,255,255,0.03)'
  const border = isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.08)'

  const contagem = AUDITORIA_LGPD_ITENS.reduce(
    (acc, i) => {
      acc[i.situacao] += 1
      return acc
    },
    { ok: 0, parcial: 0, falta: 0 },
  )

  return (
    <div className="space-y-4">
      <div className="rounded-2xl p-5" style={{ background: card, border }}>
        <h2 className="font-bold text-lg mb-1" style={{ color: title }}>
          Auditoria LGPD
        </h2>
        <p className="text-xs mb-3" style={{ color: muted }}>
          Status lido de <code>lib/lgpd/auditoria-status.ts</code> (sem tabela nova).
          Textos jurídicos nas páginas /termos e /privacidade são minuta.
        </p>
        <div className="flex gap-3 text-xs font-semibold">
          <span style={{ color: COR.ok }}>ok {contagem.ok}</span>
          <span style={{ color: COR.parcial }}>parcial {contagem.parcial}</span>
          <span style={{ color: COR.falta }}>falta {contagem.falta}</span>
        </div>
      </div>
      <div className="space-y-2">
        {AUDITORIA_LGPD_ITENS.map((item) => (
          <div
            key={item.id}
            className="rounded-xl px-4 py-3"
            style={{ background: card, border }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-sm font-semibold" style={{ color: title }}>
                  {item.id}. {item.item}
                </div>
                <div className="text-[11px] mt-1" style={{ color: muted }}>
                  {item.onde}
                </div>
                <div className="text-[11px] mt-1" style={{ color: muted }}>
                  {item.corrigir}
                </div>
              </div>
              <span
                className="text-[10px] font-bold uppercase tracking-wide px-2 py-1 rounded-md flex-shrink-0"
                style={{
                  color: COR[item.situacao],
                  border: `1px solid ${COR[item.situacao]}`,
                }}
              >
                {item.situacao}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
