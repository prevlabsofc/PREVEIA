'use client'

/**
 * Aviso amarelo não bloqueante de consistência factual antes de Gerar.
 */

import type { AlertaConsistencia } from '@/lib/validacao/consistenciaPeca'

export type AlertasConsistenciaPecaProps = {
  alertas: AlertaConsistencia[]
  onGerarMesmoAssim: () => void
  gerando?: boolean
  isLight?: boolean
}

export function AlertasConsistenciaPeca({
  alertas,
  onGerarMesmoAssim,
  gerando = false,
  isLight = true,
}: AlertasConsistenciaPecaProps) {
  if (!alertas.length) return null

  return (
    <div
      className="rounded-xl p-3 space-y-2"
      style={{
        background: isLight ? 'rgba(234,179,8,0.12)' : 'rgba(234,179,8,0.15)',
        border: '1px solid rgba(234,179,8,0.5)',
      }}
      role="status"
      aria-live="polite"
      data-testid="alertas-consistencia-peca"
    >
      <p
        className="text-xs font-semibold m-0"
        style={{ color: isLight ? '#854D0E' : '#FDE68A' }}
      >
        Confira estes pontos
      </p>
      <ul
        className="m-0 pl-4 space-y-1 text-[11px]"
        style={{ color: isLight ? '#713F12' : '#FEF3C7' }}
      >
        {alertas.map((a) => (
          <li key={a.id}>{a.mensagem}</li>
        ))}
      </ul>
      <button
        type="button"
        className="text-[10px] font-bold px-2.5 py-1 rounded-lg"
        style={{
          background: 'rgba(234,179,8,0.25)',
          color: isLight ? '#854D0E' : '#FDE68A',
          border: '1px solid rgba(234,179,8,0.55)',
        }}
        disabled={gerando}
        onClick={onGerarMesmoAssim}
        data-testid="btn-consistencia-gerar-mesmo-assim"
      >
        {gerando ? 'Gerando…' : 'Gerar mesmo assim'}
      </button>
    </div>
  )
}
