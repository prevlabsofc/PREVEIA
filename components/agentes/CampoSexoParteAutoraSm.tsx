'use client'

import type { CSSProperties, Dispatch, SetStateAction } from 'react'
import Link from 'next/link'
import { flexionarAtividadeTimeline } from '@/lib/peticao-sm-rural'
import {
  MSG_AJUDA_SEXO_SM_PARTO,
  MSG_BLOQUEIO_SEXO_MASCULINO_SM,
  clienteCadastradoSexoMasculino,
  normalizarSexoCadastro,
} from '@/lib/agentes/salario-maternidade-sexo'
import { FormField } from '@/components/ia/peticao/form'
import type { ErrosFormSm } from '@/lib/validar-form-peticao'

export type CampoSexoParteAutoraSmProps = {
  formData: Record<string, string>
  setFormData: Dispatch<SetStateAction<Record<string, string>>>
  formErrors: ErrosFormSm
  setFormErrors: Dispatch<SetStateAction<ErrosFormSm>>
  optStyle: CSSProperties
  /** Sexo no cadastro do cliente selecionado (clients.sexo). */
  clienteSexoCadastro?: string | null
  selectedClientId?: string
  onFlexionarProfissao?: (sexo: string) => Record<string, string>
  selectStyle?: CSSProperties
}

export function CampoSexoParteAutoraSm({
  formData,
  setFormData,
  formErrors,
  setFormErrors,
  optStyle,
  clienteSexoCadastro,
  selectedClientId,
  onFlexionarProfissao,
  selectStyle,
}: CampoSexoParteAutoraSmProps) {
  const valor = formData.sexo_parte_autora || ''
  const clienteMasculino = clienteCadastradoSexoMasculino(clienteSexoCadastro)
  const formMasculino = normalizarSexoCadastro(valor) === 'masculino'
  const mostrarAvisoCliente =
    Boolean(selectedClientId) && clienteMasculino

  return (
    <>
      <FormField
        label="Sexo da parte autora"
        required
        error={formErrors.sexo_parte_autora}
        help={
          formErrors.sexo_parte_autora ? undefined : MSG_AJUDA_SEXO_SM_PARTO
        }
      >
        <select
          className="input-glass w-full"
          data-testid="sm-sexo-parte-autora"
          aria-invalid={Boolean(formErrors.sexo_parte_autora)}
          aria-describedby={
            formErrors.sexo_parte_autora
              ? 'sm-sexo-parte-autora-erro'
              : 'sm-sexo-parte-autora-ajuda'
          }
          value={valor || 'feminino'}
          onChange={e => {
            const v = e.target.value
            const patchProf =
              onFlexionarProfissao?.(v) ??
              (() => {
                const flex = (campo: string) =>
                  flexionarAtividadeTimeline(
                    formData[campo] || formData.profession || formData.atividade || '',
                    v,
                  )
                return {
                  atividade: flex('atividade'),
                  profession: flex('profession'),
                  profissao: flex('profissao'),
                }
              })()
            setFormData(p => ({
              ...p,
              sexo_parte_autora: v,
              ...patchProf,
            }))
            setFormErrors(p => ({
              ...p,
              sexo_parte_autora: v ? undefined : 'Informe o sexo da parte autora',
            }))
          }}
          style={selectStyle}
        >
          <option value="feminino" style={optStyle}>
            Feminino
          </option>
          <option value="masculino" disabled aria-disabled style={optStyle}>
            Masculino
          </option>
        </select>
        {formErrors.sexo_parte_autora ? (
          <span id="sm-sexo-parte-autora-erro" className="sr-only">
            {formErrors.sexo_parte_autora}
          </span>
        ) : (
          <span id="sm-sexo-parte-autora-ajuda" className="sr-only">
            {MSG_AJUDA_SEXO_SM_PARTO}
          </span>
        )}
      </FormField>

      {(mostrarAvisoCliente || formMasculino) ? (
        <div
          className="rounded-xl p-3 text-sm"
          role="alert"
          data-testid="sm-aviso-sexo-masculino"
          style={{
            border: '1px solid rgba(239,68,68,0.35)',
            background: 'rgba(239,68,68,0.08)',
            color: 'inherit',
          }}
        >
          <p className="font-medium mb-2">{MSG_BLOQUEIO_SEXO_MASCULINO_SM}</p>
          {selectedClientId ? (
            <Link
              href={`/clientes/${selectedClientId}`}
              className="text-sm font-semibold underline"
              style={{ color: '#D4AF37' }}
            >
              Abrir cadastro do cliente
            </Link>
          ) : null}
        </div>
      ) : null}
    </>
  )
}