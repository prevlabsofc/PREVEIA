'use client'

/**
 * TRF + OAB usados na petição (preenchidos automaticamente, editáveis).
 */

import type { CSSProperties } from 'react'
import { FormField } from '@/components/ia/peticao/form'
import { TRFS, labelTrf } from '@/lib/jurisdicao/trf'
import {
  avisoOabUfAusente,
  formatarOabLabel,
  type LawyerOab,
} from '@/lib/lawyer-oabs'

export type CamposJurisdicaoOabProps = {
  form: Record<string, string>
  onChange: (patch: Record<string, string>) => void
  oabs: LawyerOab[]
  /** UF do cliente (autor) — para aviso de OAB ausente */
  ufCliente?: string
  /** true quando subseção não foi mapeada automaticamente */
  subsecaoSemMapeamento?: boolean
  optionStyle?: CSSProperties
  className?: string
}

export function CamposJurisdicaoOab({
  form,
  onChange,
  oabs,
  ufCliente,
  subsecaoSemMapeamento,
  optionStyle,
  className,
}: CamposJurisdicaoOabProps) {
  const opt = optionStyle || { background: '#111' }
  const uf = String(ufCliente || form.autor_uf || '').trim().toUpperCase()
  const oabUfForm = String(form.oab_uf || '').trim().toUpperCase()
  const semOabNaUf =
    Boolean(uf) &&
    !oabs.some((o) => String(o.uf || '').toUpperCase() === uf) &&
    oabUfForm !== uf
  const avisoOab = semOabNaUf ? avisoOabUfAusente(uf) : null

  const oabSelectValue = (() => {
    if (form.oab_id && oabs.some((o) => o.id === form.oab_id)) return form.oab_id
    const match = oabs.find(
      (o) =>
        String(o.numero) === String(form.oab_number || '') &&
        String(o.uf || '').toUpperCase() === oabUfForm,
    )
    return match?.id || (oabs[0]?.id ?? '')
  })()

  return (
    <div className={className || 'space-y-3'}>
      <FormField label="Tribunal (TRF)" help="Definido automaticamente pela UF do cliente. Pode alterar.">
        <select
          className="input-glass w-full"
          value={form.trf || ''}
          onChange={(e) => onChange({ trf: e.target.value })}
        >
          <option value="" style={opt}>Selecione</option>
          {TRFS.map((t) => (
            <option key={t.codigo} value={t.codigo} style={opt}>
              {labelTrf(t.codigo)} ({t.ufs.join(', ')})
            </option>
          ))}
        </select>
      </FormField>

      <FormField
        label="OAB na petição"
        help={
          avisoOab
            ? undefined
            : 'Usa a OAB da UF do cliente, se existir; senão a principal.'
        }
      >
        {oabs.length > 0 ? (
          <select
            className="input-glass w-full"
            value={oabSelectValue}
            onChange={(e) => {
              const id = e.target.value
              const o = oabs.find((x) => x.id === id)
              if (!o) return
              onChange({
                oab_id: o.id,
                oab_number: o.numero,
                oab_uf: String(o.uf || '').toUpperCase(),
              })
            }}
          >
            {oabs.map((o) => (
              <option key={o.id} value={o.id} style={opt}>
                {formatarOabLabel(o)}
              </option>
            ))}
          </select>
        ) : (
          <div className="peticao-form-grid-2">
            <input
              className="input-glass w-full"
              value={form.oab_number || ''}
              onChange={(e) => onChange({ oab_number: e.target.value })}
              placeholder="Número"
            />
            <input
              className="input-glass w-full"
              value={form.oab_uf || ''}
              onChange={(e) =>
                onChange({ oab_uf: e.target.value.toUpperCase().slice(0, 2) })
              }
              placeholder="UF"
              maxLength={2}
            />
          </div>
        )}
        {avisoOab && (
          <p className="text-xs mt-1.5" style={{ color: '#D4AF37' }}>
            {avisoOab}
          </p>
        )}
      </FormField>

      {subsecaoSemMapeamento && (
        <p className="text-xs" style={{ color: '#D4AF37' }}>
          Subseção não mapeada para este município. Digite manualmente no campo Subseção judiciária — a geração não fica bloqueada.
        </p>
      )}
    </div>
  )
}
