'use client'

import { HelpCircle } from 'lucide-react'
import {
  labelPosicaoFolha,
  type PosicaoFolhaRosto,
} from '@/lib/folha-rosto/posicao'

const AJUDA =
  'Capa: a folha de rosto vai como primeira página da petição, sem numeração. Separada: você baixa a folha de rosto em um arquivo próprio.'

/**
 * Controle segmentado grande (altura 44px, texto 15px).
 * Folha de rosto: [ Como capa ] [ Arquivo separado ]
 */
export function FolhaRostoPosicaoControle({
  value,
  onChange,
  compact = false,
  className = '',
}: {
  value: PosicaoFolhaRosto
  onChange: (v: PosicaoFolhaRosto) => void
  /** Mobile / menu ⋯ */
  compact?: boolean
  className?: string
}) {
  const h = compact ? 36 : 44
  const fs = compact ? 13 : 15

  return (
    <div
      className={`folha-rosto-posicao-ctrl ${className}`.trim()}
      role="group"
      aria-label="Folha de rosto"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 10,
        width: '100%',
      }}
    >
      <span
        style={{
          fontSize: fs,
          fontWeight: 500,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
        }}
      >
        Folha de rosto:
        <button
          type="button"
          title={AJUDA}
          aria-label={AJUDA}
          style={{
            border: 'none',
            background: 'transparent',
            padding: 0,
            cursor: 'help',
            color: 'inherit',
            opacity: 0.7,
            display: 'inline-flex',
          }}
        >
          <HelpCircle size={16} />
        </button>
      </span>
      <div
        style={{
          display: 'inline-flex',
          borderRadius: 10,
          border: '1px solid var(--form-input-border, #ccc)',
          overflow: 'hidden',
          height: h,
        }}
      >
        {(['capa', 'separada'] as const).map((op) => {
          const ativo = value === op
          return (
            <button
              key={op}
              type="button"
              onClick={() => onChange(op)}
              aria-pressed={ativo}
              style={{
                height: h,
                padding: '0 14px',
                fontSize: fs,
                fontWeight: ativo ? 600 : 500,
                border: 'none',
                cursor: 'pointer',
                background: ativo
                  ? 'var(--form-accent, #D9A21B)'
                  : 'var(--form-input-bg, transparent)',
                color: ativo
                  ? '#1a1a1a'
                  : 'var(--form-text, inherit)',
              }}
            >
              {labelPosicaoFolha(op)}
            </button>
          )
        })}
      </div>
    </div>
  )
}
