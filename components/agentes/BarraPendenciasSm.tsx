'use client'

import { useState } from 'react'
import {
  listarPendenciasSmRural,
  type ItemPendenciaSm,
} from '@/lib/agentes/sm-rural-pendencias'

type Props = {
  formData: Record<string, string>
  contexto?: string
  observacoesCliente?: string
  isLight?: boolean
  onFocarCampo: (campo: string) => void
}

function focarEDestacar(campo: string, onFocar: (c: string) => void) {
  onFocar(campo)
  const el =
    document.querySelector(`[data-field="${campo}"]`) ||
    document.getElementById(`campo-${campo}`)
  if (el instanceof HTMLElement) {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    el.classList.add('campo-destaque-pendencia')
    const focusable = el.matches('input, textarea, select')
      ? el
      : el.querySelector('input, textarea, select')
    if (focusable instanceof HTMLElement) focusable.focus()
    window.setTimeout(() => {
      el.classList.remove('campo-destaque-pendencia')
    }, 2000)
  }
}

function ListaItens({
  titulo,
  itens,
  cor,
  onClick,
}: {
  titulo: string
  itens: ItemPendenciaSm[]
  cor: string
  onClick: (campo: string) => void
}) {
  if (!itens.length) return null
  return (
    <div className="barra-pendencias-grupo">
      <p className="barra-pendencias-grupo-titulo" style={{ color: cor }}>
        {titulo} ({itens.length})
      </p>
      <ul className="barra-pendencias-lista">
        {itens.map((i) => (
          <li key={`${i.tipo}:${i.campo}`}>
            <button
              type="button"
              className="barra-pendencias-item"
              onClick={() => onClick(i.campo)}
            >
              {i.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Barra "Só o que falta" acima de Salvar/Gerar. */
export function BarraPendenciasSm({
  formData,
  contexto,
  observacoesCliente,
  isLight = false,
  onFocarCampo,
}: Props) {
  const [opcionaisAbertos, setOpcionaisAbertos] = useState(false)
  const { obrigatorios, colchetes, opcionais, tudoPreenchido } =
    listarPendenciasSmRural(formData, { contexto, observacoesCliente })

  const muted = isLight ? '#6B7280' : '#9CA3AF'
  const border = isLight ? '#E5E7EB' : 'rgba(255,255,255,0.1)'

  if (tudoPreenchido) {
    return (
      <div
        className="barra-pendencias-sm barra-pendencias-ok"
        style={{ borderColor: 'rgba(34,197,94,0.45)' }}
        role="status"
      >
        <span style={{ color: '#22C55E', fontWeight: 600, fontSize: 13 }}>
          Tudo preenchido
        </span>
      </div>
    )
  }

  return (
    <div
      className="barra-pendencias-sm"
      style={{ borderColor: border }}
      aria-label="Só o que falta"
    >
      <p
        className="barra-pendencias-titulo"
        style={{ color: muted }}
      >
        Só o que falta
      </p>
      <ListaItens
        titulo="Obrigatórios"
        itens={obrigatorios}
        cor="#ef4444"
        onClick={(c) => focarEDestacar(c, onFocarCampo)}
      />
      <ListaItens
        titulo="Trechos [colchetes]"
        itens={colchetes}
        cor="#D9A21B"
        onClick={(c) => focarEDestacar(c, onFocarCampo)}
      />
      {opcionais.length > 0 ? (
        <div className="barra-pendencias-grupo">
          <button
            type="button"
            className="barra-pendencias-grupo-titulo"
            style={{ color: muted, background: 'none', border: 0, cursor: 'pointer', padding: 0 }}
            onClick={() => setOpcionaisAbertos((v) => !v)}
            aria-expanded={opcionaisAbertos}
          >
            Opcionais ({opcionais.length}) {opcionaisAbertos ? '▴' : '▾'}
          </button>
          {opcionaisAbertos ? (
            <ul className="barra-pendencias-lista">
              {opcionais.map((i) => (
                <li key={`opcional:${i.campo}`}>
                  <button
                    type="button"
                    className="barra-pendencias-item"
                    onClick={() => focarEDestacar(i.campo, onFocarCampo)}
                  >
                    {i.label}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

/** Mesma lista para a etapa Revisar e confirmar. */
export function ListaPendenciasRevisao({
  formData,
  contexto,
  observacoesCliente,
  onFocarCampo,
}: Omit<Props, 'isLight'>) {
  const { obrigatorios, colchetes, opcionais, tudoPreenchido } =
    listarPendenciasSmRural(formData, { contexto, observacoesCliente })
  if (tudoPreenchido) {
    return (
      <p style={{ color: '#22C55E', fontSize: 13, fontWeight: 600 }}>
        Tudo preenchido
      </p>
    )
  }
  const todos = [...obrigatorios, ...colchetes, ...opcionais]
  return (
    <ul className="barra-pendencias-lista" style={{ margin: 0 }}>
      {todos.map((i) => (
        <li key={`rev:${i.tipo}:${i.campo}`}>
          <button
            type="button"
            className="barra-pendencias-item"
            onClick={() => focarEDestacar(i.campo, onFocarCampo)}
          >
            {i.tipo === 'colchete' ? `[ ] ${i.label}` : i.label}
            {i.tipo === 'obrigatorio' ? ' *' : ''}
          </button>
        </li>
      ))}
    </ul>
  )
}
