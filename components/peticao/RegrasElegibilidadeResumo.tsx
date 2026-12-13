'use client'

/**
 * Resumo de bloqueios/avisos no topo do formulário de petição.
 * Acessível (aria), mobile-friendly, sem spinner.
 */

import type { ProblemaRegra, ResultadoRegras } from '@/lib/peticoes/regras-elegibilidade'

export type RegrasElegibilidadeResumoProps = {
  resultado: ResultadoRegras
  onFocarCampo?: (campo: string) => void
  onGerarMesmoAssim?: () => void
  gerando?: boolean
  isLight?: boolean
}

export function RegrasElegibilidadeResumo({
  resultado,
  onFocarCampo,
  onGerarMesmoAssim,
  gerando = false,
  isLight = true,
}: RegrasElegibilidadeResumoProps) {
  if (!resultado.bloqueios.length && !resultado.avisos.length) return null

  const bgErro = isLight ? 'rgba(239,68,68,0.08)' : 'rgba(239,68,68,0.12)'
  const borderErro = 'rgba(239,68,68,0.45)'
  const bgAviso = isLight ? 'rgba(234,179,8,0.12)' : 'rgba(234,179,8,0.15)'
  const borderAviso = 'rgba(234,179,8,0.5)'

  return (
    <div
      className="rounded-lg px-3 py-2.5 mb-3 space-y-2 text-[12px] leading-snug"
      style={{
        background: resultado.bloqueios.length ? bgErro : bgAviso,
        border: `1px solid ${resultado.bloqueios.length ? borderErro : borderAviso}`,
        color: isLight ? '#1E1E1E' : '#F5F5F5',
      }}
      role="status"
      aria-live="polite"
      data-testid="regras-elegibilidade-resumo"
    >
      {resultado.resumo ? (
        <p className="font-semibold m-0" data-testid="regras-resumo-texto">
          {resultado.resumo}
        </p>
      ) : null}

      {resultado.bloqueios.length > 0 ? (
        <ul className="m-0 pl-4 space-y-1" aria-label="Itens para corrigir">
          {resultado.bloqueios.map((p) => (
            <ItemProblema
              key={p.id}
              problema={p}
              severidade="bloqueio"
              onFocarCampo={onFocarCampo}
            />
          ))}
        </ul>
      ) : null}

      {resultado.avisos.length > 0 ? (
        <ul className="m-0 pl-4 space-y-1" aria-label="Avisos">
          {resultado.avisos.map((p) => (
            <ItemProblema
              key={p.id}
              problema={p}
              severidade="aviso"
              onFocarCampo={onFocarCampo}
            />
          ))}
        </ul>
      ) : null}

      {!resultado.impedeGerar && resultado.avisos.length > 0 && onGerarMesmoAssim ? (
        <div className="pt-1">
          <button
            type="button"
            className="px-3 py-1.5 rounded-md text-[11px] font-bold"
            style={{
              background: 'rgba(234,179,8,0.25)',
              color: isLight ? '#854D0E' : '#FDE68A',
              border: '1px solid rgba(234,179,8,0.55)',
            }}
            disabled={gerando}
            onClick={onGerarMesmoAssim}
            data-testid="btn-gerar-mesmo-assim"
          >
            {gerando ? 'Gerando…' : 'Gerar mesmo assim'}
          </button>
        </div>
      ) : null}
    </div>
  )
}

function ItemProblema({
  problema,
  severidade,
  onFocarCampo,
}: {
  problema: ProblemaRegra
  severidade: 'bloqueio' | 'aviso'
  onFocarCampo?: (campo: string) => void
}) {
  return (
    <li>
      {onFocarCampo && problema.campo ? (
        <button
          type="button"
          className="underline text-left"
          style={{ color: severidade === 'bloqueio' ? '#DC2626' : '#CA8A04' }}
          onClick={() => onFocarCampo(problema.campo)}
          aria-describedby={`regra-msg-${problema.id}`}
        >
          <span id={`regra-msg-${problema.id}`}>{problema.mensagem}</span>
        </button>
      ) : (
        <span style={{ color: severidade === 'bloqueio' ? '#DC2626' : '#CA8A04' }}>
          {problema.mensagem}
        </span>
      )}
    </li>
  )
}
