'use client'

/**
 * Seletor obrigatório Agricultor(a) / Pescador(a) artesanal —
 * botões grandes lado a lado (não dropdown).
 */

import type { CSSProperties } from 'react'
import {
  ATIVIDADES_SEGURADO_ESPECIAL,
  LABEL_ATIVIDADE_SEGURADO,
  TITULO_SECAO_ATIVIDADE_SEGURADO,
  rotuloBotaoAtividade,
  type AtividadeSeguradoEspecial,
} from '@/lib/agentes/atividade-segurado-especial'
import { FormField, FormSection } from '@/components/ia/peticao/form'

export type SeletorAtividadeSeguradoEspecialProps = {
  value: AtividadeSeguradoEspecial | '' | null | undefined
  onChange: (atividade: AtividadeSeguradoEspecial) => void
  error?: string
  isLight?: boolean
  /** Quando false, só o FormField (sem FormSection). */
  comSecao?: boolean
}

export function SeletorAtividadeSeguradoEspecial({
  value,
  onChange,
  error,
  isLight = false,
  comSecao = true,
}: SeletorAtividadeSeguradoEspecialProps) {
  const selecionado = value === 'agricultor' || value === 'pescador' ? value : ''

  const botoes = (
    <FormField
      label={LABEL_ATIVIDADE_SEGURADO}
      required
      error={error}
      fieldKey="atividade_segurado_especial"
    >
      <div
        className="peticao-form-grid-2"
        role="group"
        aria-label={LABEL_ATIVIDADE_SEGURADO}
        data-field="atividade_segurado_especial"
      >
        {ATIVIDADES_SEGURADO_ESPECIAL.map((op) => {
          const ativo = selecionado === op
          const style: CSSProperties = {
            minHeight: 56,
            padding: '14px 16px',
            fontSize: 15,
            fontWeight: 600,
            borderRadius: 12,
            cursor: 'pointer',
            width: '100%',
            border: ativo
              ? '2px solid #D4AF37'
              : isLight
                ? '1px solid #E5E7EB'
                : '1px solid #2A2A2A',
            background: ativo
              ? isLight
                ? 'rgba(212,175,55,0.12)'
                : 'rgba(212,175,55,0.14)'
              : isLight
                ? '#FFFFFF'
                : '#121212',
            color: ativo ? '#D4AF37' : isLight ? '#18213A' : '#FFFFFF',
          }
          return (
            <button
              key={op}
              type="button"
              aria-pressed={ativo}
              onClick={() => onChange(op)}
              style={style}
            >
              {rotuloBotaoAtividade(op)}
            </button>
          )
        })}
      </div>
    </FormField>
  )

  if (!comSecao) return botoes

  return (
    <FormSection title={TITULO_SECAO_ATIVIDADE_SEGURADO}>{botoes}</FormSection>
  )
}
