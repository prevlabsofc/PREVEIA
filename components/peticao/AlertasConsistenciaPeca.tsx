'use client'

/**
 * Aviso amarelo não bloqueante de consistência factual antes de Gerar.
 * Recolhível: começa fechado com contador; expandido com altura máx. ~30vh.
 */

import { useEffect, useState } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import type { AlertaConsistencia } from '@/lib/validacao/consistenciaPeca'

export type AlertasConsistenciaPecaProps = {
  alertas: AlertaConsistencia[]
  onGerarMesmoAssim: () => void
  /** Quando false, oculta o botão (ex.: ainda há bloqueio duro de validação). */
  mostrarGerarMesmoAssim?: boolean
  onFocarCampo?: (campo: string) => void
  gerando?: boolean
  isLight?: boolean
  /** Inicia recolhido (default true). */
  iniciaRecolhido?: boolean
  /** Incrementar para forçar abertura (ex.: após “Gerar” com pendências). */
  abrirSinal?: number
  /** Incrementar para fechar (ex.: ao rolar até o primeiro campo faltante). */
  fecharSinal?: number
}

export function AlertasConsistenciaPeca({
  alertas,
  onGerarMesmoAssim,
  mostrarGerarMesmoAssim = true,
  onFocarCampo,
  gerando = false,
  isLight = true,
  iniciaRecolhido = true,
  abrirSinal = 0,
  fecharSinal = 0,
}: AlertasConsistenciaPecaProps) {
  const [aberto, setAberto] = useState(!iniciaRecolhido)

  useEffect(() => {
    if (abrirSinal > 0) setAberto(true)
  }, [abrirSinal])

  useEffect(() => {
    if (fecharSinal > 0) setAberto(false)
  }, [fecharSinal])

  if (!alertas.length) return null

  const n = alertas.length
  const contador = n === 1 ? '1 pendência' : `${n} pendências`
  const tituloColor = isLight ? '#854D0E' : '#FDE68A'
  const textoColor = isLight ? '#713F12' : '#FEF3C7'

  return (
    <div
      className="rounded-xl overflow-hidden"
      style={{
        background: isLight ? 'rgba(234,179,8,0.12)' : 'rgba(234,179,8,0.15)',
        border: '1px solid rgba(234,179,8,0.5)',
      }}
      role="status"
      aria-live="polite"
      data-testid="alertas-consistencia-peca"
    >
      <button
        type="button"
        className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left"
        onClick={() => setAberto((v) => !v)}
        aria-expanded={aberto}
        data-testid="alertas-consistencia-toggle"
      >
        <span className="min-w-0">
          <span
            className="block text-xs font-semibold m-0"
            style={{ color: tituloColor }}
          >
            Confira estes pontos
          </span>
          <span
            className="block text-[11px] font-medium mt-0.5"
            style={{ color: textoColor }}
            data-testid="alertas-consistencia-contador"
          >
            {contador}
          </span>
        </span>
        {aberto ? (
          <ChevronUp size={16} style={{ color: tituloColor, flexShrink: 0 }} />
        ) : (
          <ChevronDown size={16} style={{ color: tituloColor, flexShrink: 0 }} />
        )}
      </button>

      {aberto ? (
        <div className="px-3 pb-3 space-y-2 border-t border-yellow-700/20">
          <ul
            className="m-0 pl-4 pr-1 pt-2 space-y-1 text-[11px] overflow-y-auto overscroll-contain"
            style={{ color: textoColor, maxHeight: '30vh' }}
            data-testid="alertas-consistencia-lista"
          >
            {alertas.map((a) => (
              <li key={a.id}>
                {onFocarCampo && a.campo ? (
                  <button
                    type="button"
                    className="underline text-left"
                    style={{ color: textoColor }}
                    onClick={() => onFocarCampo(a.campo)}
                  >
                    {a.mensagem}
                  </button>
                ) : (
                  a.mensagem
                )}
              </li>
            ))}
          </ul>
          {mostrarGerarMesmoAssim ? (
            <button
              type="button"
              className="text-[10px] font-bold px-2.5 py-1 rounded-lg"
              style={{
                background: 'rgba(234,179,8,0.25)',
                color: tituloColor,
                border: '1px solid rgba(234,179,8,0.55)',
              }}
              disabled={gerando}
              onClick={onGerarMesmoAssim}
              data-testid="btn-consistencia-gerar-mesmo-assim"
            >
              {gerando ? 'Gerando…' : 'Gerar mesmo assim'}
            </button>
          ) : (
            <p
              className="text-[10px] m-0 leading-snug"
              style={{ color: textoColor }}
              data-testid="alertas-consistencia-bloqueio-duro"
            >
              Preencha os campos obrigatórios (incl. textos do advogado) para
              liberar a geração.
            </p>
          )}
        </div>
      ) : null}
    </div>
  )
}
