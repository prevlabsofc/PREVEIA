'use client'

import type { EstiloPeticao } from '@/lib/peticao-export'
import { CORES_BARRA_PETICAO } from '@/lib/peticoes/provas-rurais-sm'

const OPCOES: {
  id: EstiloPeticao
  label: string
  desc: string
}[] = [
  {
    id: 'moderno',
    label: 'Moderno — Barras coloridas',
    desc: 'Barras coloridas',
  },
  {
    id: 'classico',
    label: 'Clássico/Sóbrio — Preto + negrito + sublinhado',
    desc: 'Preto · negrito · sublinhado',
  },
]

/** Seletor de estilo + bolinhas de cor + prévia (layout da imagem). */
export function EstiloFormatacao({
  estilo,
  onEstilo,
  cor,
  onCor,
}: {
  estilo: EstiloPeticao
  onEstilo: (v: EstiloPeticao) => void
  cor: string
  onCor: (v: string) => void
}) {
  return (
    <div className="peticao-estilo">
      <div className="peticao-estilo-opcoes">
        {OPCOES.map(op => {
          const ativo = estilo === op.id
          return (
            <button
              key={op.id}
              type="button"
              className="peticao-estilo-card"
              data-ativo={ativo ? 'true' : 'false'}
              onClick={() => onEstilo(op.id)}
              aria-pressed={ativo}
            >
              <div className="peticao-estilo-thumb" data-estilo={op.id} aria-hidden>
                {op.id === 'moderno' ? (
                  <>
                    <span className="peticao-estilo-thumb-bar" style={{ background: cor || '#D9A21B' }} />
                    <span className="peticao-estilo-thumb-line" />
                    <span className="peticao-estilo-thumb-line short" />
                  </>
                ) : (
                  <>
                    <span className="peticao-estilo-thumb-line classico" />
                    <span className="peticao-estilo-thumb-line classico short" />
                    <span className="peticao-estilo-thumb-line classico" />
                  </>
                )}
              </div>
              <div className="peticao-estilo-card-text">
                <span className="peticao-estilo-card-label">{op.label}</span>
              </div>
            </button>
          )
        })}
      </div>

      {estilo === 'moderno' ? (
        <div className="peticao-estilo-cores-row">
          <div className="peticao-estilo-cores">
            <span className="peticao-form-label" style={{ marginBottom: 0 }}>
              Cor da barra
            </span>
            <div className="peticao-estilo-swatches">
              {CORES_BARRA_PETICAO.map(c => (
                <button
                  key={c}
                  type="button"
                  className="peticao-estilo-swatch"
                  data-ativo={cor === c ? 'true' : 'false'}
                  style={{ background: c }}
                  onClick={() => onCor(c)}
                  aria-label={`Cor ${c}`}
                />
              ))}
            </div>
          </div>
          <div className="peticao-estilo-divider" aria-hidden />
          <div className="peticao-estilo-previa">
            <span className="peticao-estilo-previa-label">Prévia:</span>
            <div className="peticao-estilo-previa-box">
              <span
                className="peticao-estilo-previa-bar"
                style={{ background: cor || '#D9A21B' }}
              />
              <span className="peticao-estilo-previa-lines">
                <span />
                <span />
              </span>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
