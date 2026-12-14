'use client'

/**
 * Formulário modelo fixo Seguro-Defeso (Pescador Ribeirinho Rural V3).
 * Campos de entrevista/teses/síntese: preenchidos pelo advogado (IA não escreve).
 */

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type Dispatch,
  type KeyboardEvent,
  type SetStateAction,
} from 'react'
import { FormSection, FormField } from '@/components/ia/peticao/form'
import {
  ClienteCombobox,
  type ClienteComboboxHandle,
} from '@/components/clientes/ClienteCombobox'
import {
  CAMPOS_ANO_SEGURO_DEFESO,
  CAMPOS_DATA_SEGURO_DEFESO,
} from '@/lib/seguro-defeso/validar'
import {
  ESTADO_CIVIL_SD_OPTS,
  LIMITES_CAMPO_SD,
  PROFISSAO_SD_SUGESTOES,
  estadoCivilKeyFromValor,
  flexionarEstadoCivilSd,
  flexionarNacionalidadeSd,
  flexionarProfissaoSd,
  gravarRascunhoSd,
  limparRascunhoSd,
  novoDraftIdSd,
} from '@/lib/seguro-defeso/form-helpers'
import {
  mascaraAno,
  mascaraCPF,
  mascaraDataBR,
  validarAno,
  validarDataPeticao,
} from '@/lib/validar-form-peticao'
import { uploadAnexo } from '@/lib/anexos/upload'
import { createClientComponentClient } from '@/lib/supabase/client'
import { AGENT_SEGURO_DEFESO } from '@/lib/seguro-defeso/constantes'

type ErrosFormulario = Record<string, string | undefined>

const SET_CAMPOS_DATA = new Set<string>(CAMPOS_DATA_SEGURO_DEFESO)
const SET_CAMPOS_ANO = new Set<string>(CAMPOS_ANO_SEGURO_DEFESO)

export type FormularioSeguroDefesoProps = {
  isLight: boolean
  formData: Record<string, string>
  setFormData: Dispatch<SetStateAction<Record<string, string>>>
  formErrors: ErrosFormulario
  setFormErrors: Dispatch<SetStateAction<ErrosFormulario>>
  selectedClientId: string
  clientes: { id: string; name: string; cpf?: string | null }[]
  onSelecionarCliente: (clienteId: string) => void
  optionStyle?: CSSProperties
  onGerar?: () => void
  gerando?: boolean
  showFooter?: boolean
  /** Office id para path de anexo privado. */
  officeId?: string | null
  clientIdParaAnexo?: string | null
  /** Limpa cliente selecionado ao limpar o formulário. */
  onLimparCliente?: () => void
}

function setField(
  setFormData: Dispatch<SetStateAction<Record<string, string>>>,
  setFormErrors: Dispatch<SetStateAction<ErrosFormulario>>,
  key: string,
  value: string,
) {
  setFormData((prev) => ({ ...prev, [key]: value }))
  setFormErrors((prev) => {
    if (!prev[key]) return prev
    const next = { ...prev }
    delete next[key]
    return next
  })
}

export function FormularioSeguroDefeso({
  isLight,
  formData,
  setFormData,
  formErrors,
  setFormErrors,
  selectedClientId,
  clientes: _clientes,
  onSelecionarCliente,
  optionStyle,
  onGerar,
  gerando = false,
  showFooter = true,
  officeId,
  clientIdParaAnexo,
  onLimparCliente,
}: FormularioSeguroDefesoProps) {
  const clienteRef = useRef<ClienteComboboxHandle>(null)
  const formRootRef = useRef<HTMLDivElement>(null)
  const nascimentoRef = useRef<HTMLInputElement>(null)
  const [uploadingFig, setUploadingFig] = useState<'01' | '02' | null>(null)
  const [figErro, setFigErro] = useState<string | null>(null)
  const [avisoCadastro, setAvisoCadastro] = useState(false)
  const draftIdRef = useRef<string>('')

  // TODO-INTEGRACAO: sugestão por IA para entrevista/teses/síntese — desligada por padrão.
  const sugestaoIaHabilitada = false

  // Rascunho automático (sem CPF em texto aberto).
  useEffect(() => {
    if (!draftIdRef.current) {
      draftIdRef.current = formData._draft_id || novoDraftIdSd()
      if (!formData._draft_id) {
        setFormData((prev) =>
          prev._draft_id ? prev : { ...prev, _draft_id: draftIdRef.current },
        )
      }
    }
  }, [formData._draft_id, setFormData])

  useEffect(() => {
    if (formData._preenchido_cadastro === '1') {
      setAvisoCadastro(true)
    }
  }, [formData._preenchido_cadastro])

  useEffect(() => {
    const draftId = draftIdRef.current || formData._draft_id
    if (!draftId) return
    const t = window.setTimeout(() => {
      try {
        gravarRascunhoSd({
          agentKey: AGENT_SEGURO_DEFESO,
          draftId,
          formData,
          selectedClientId,
        })
      } catch {
        /* ignore quota */
      }
    }, 800)
    return () => window.clearTimeout(t)
  }, [formData, selectedClientId])

  const inputCls = isLight
    ? 'w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900'
    : 'w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white'

  const labelMuted = isLight ? 'text-gray-500 text-xs' : 'text-gray-400 text-xs'

  const onChange =
    (key: string) =>
    (
      e: React.ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) => {
      let v = e.target.value
      if (key === 'cpf') v = mascaraCPF(v)
      else if (SET_CAMPOS_DATA.has(key)) v = mascaraDataBR(v)
      else if (SET_CAMPOS_ANO.has(key)) v = mascaraAno(v)
      const lim =
        key in LIMITES_CAMPO_SD
          ? LIMITES_CAMPO_SD[key as keyof typeof LIMITES_CAMPO_SD]
          : undefined
      if (lim != null) v = v.slice(0, lim)
      setField(setFormData, setFormErrors, key, v)
    }

  function aplicarConcordancia(nascidoA: string) {
    setFormData((prev) => ({
      ...prev,
      nascido_a: nascidoA,
      nacionalidade: flexionarNacionalidadeSd(
        prev.nacionalidade || 'brasileiro(a)',
        nascidoA,
      ),
      estado_civil: prev.estado_civil
        ? flexionarEstadoCivilSd(prev.estado_civil, nascidoA)
        : prev.estado_civil,
      profissao: prev.profissao
        ? flexionarProfissaoSd(prev.profissao, nascidoA)
        : prev.profissao,
    }))
    setFormErrors((prev) => {
      if (!prev.nascido_a) return prev
      const next = { ...prev }
      delete next.nascido_a
      return next
    })
  }

  function onEnterProximoCampo(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'Enter') return
    const target = e.target
    if (!(target instanceof HTMLElement)) return
    if (target.tagName === 'TEXTAREA' || target.tagName === 'BUTTON') return
    if (target instanceof HTMLInputElement && target.type === 'file') return
    e.preventDefault()
    const root = formRootRef.current
    if (!root) return
    const focusable = Array.from(
      root.querySelectorAll<HTMLElement>(
        'input:not([type="file"]):not([disabled]), select:not([disabled]), textarea:not([disabled])',
      ),
    )
    const idx = focusable.indexOf(target)
    if (idx >= 0 && idx < focusable.length - 1) {
      focusable[idx + 1]?.focus()
    }
  }

  function limparFormulario() {
    if (
      typeof window !== 'undefined' &&
      !window.confirm('Limpar todo o formulário? Esta ação não pode ser desfeita.')
    ) {
      return
    }
    const draftId = draftIdRef.current || novoDraftIdSd()
    draftIdRef.current = draftId
    limparRascunhoSd(AGENT_SEGURO_DEFESO, draftId)
    setFormData({
      nacionalidade: 'brasileiro(a)',
      _draft_id: draftId,
    })
    setFormErrors({})
    setAvisoCadastro(false)
    onLimparCliente?.()
  }

  const onBlurData =
    (key: string) =>
    () => {
      const v = String(formData[key] || '').trim()
      if (!v) return
      const msg =
        key === 'nascimento'
          ? validarDataPeticao(v, true, { permitirFuturo: false })
          : validarDataPeticao(v, true)
      if (msg) {
        setFormErrors((prev) => ({ ...prev, [key]: msg }))
      }
    }

  const onBlurAno =
    (key: string) =>
    () => {
      const v = String(formData[key] || '').trim()
      if (!v) return
      const msg = validarAno(v, true)
      if (msg) {
        setFormErrors((prev) => ({ ...prev, [key]: msg }))
      }
    }

  async function uploadFigura(which: '01' | '02', file: File | null) {
    if (!file) return
    if (!officeId || !clientIdParaAnexo) {
      setFigErro('Selecione um cliente e confirme o escritório antes de anexar.')
      return
    }
    setFigErro(null)
    setUploadingFig(which)
    try {
      const meta = await uploadAnexo({
        supabase: createClientComponentClient(),
        officeId,
        refId: clientIdParaAnexo,
        file,
        contexto: 'peticao',
      })
      const key = which === '01' ? 'figura_01_src' : 'figura_02_src'
      const pathKey = which === '01' ? 'figura_01_path' : 'figura_02_path'
      setField(setFormData, setFormErrors, key, meta.url || '')
      setField(setFormData, setFormErrors, pathKey, meta.path)
    } catch (err) {
      setFigErro(err instanceof Error ? err.message : 'Falha no upload da figura')
    } finally {
      setUploadingFig(null)
    }
  }

  const err = (k: string) => formErrors[k]
  const estadoCivilKey = estadoCivilKeyFromValor(formData.estado_civil || '')

  return (
    <div
      ref={formRootRef}
      className="space-y-4"
      onKeyDown={onEnterProximoCampo}
    >
      <FormSection title="Cliente">
        <ClienteCombobox
          ref={clienteRef}
          value={selectedClientId}
          onChange={(id) => onSelecionarCliente(id)}
          isLight={isLight}
          allowNone
          noneLabel="Sem cliente cadastrado — usar nome manual"
          allowCreate
        />
        {avisoCadastro ? (
          <div
            className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs"
            style={{
              background: isLight ? 'rgba(34,197,94,0.1)' : 'rgba(34,197,94,0.15)',
              border: '1px solid rgba(34,197,94,0.35)',
              color: isLight ? '#166534' : '#86EFAC',
            }}
            role="status"
          >
            <span>Preenchido do cadastro — você pode editar os campos.</span>
            <button
              type="button"
              className="underline opacity-80 hover:opacity-100"
              onClick={() => {
                setAvisoCadastro(false)
                setField(setFormData, setFormErrors, '_preenchido_cadastro', '')
              }}
            >
              Ok
            </button>
          </div>
        ) : null}
        <div className="mt-2">
          <button
            type="button"
            className="text-xs font-medium underline"
            style={{ color: isLight ? '#6B7280' : '#9CA3AF' }}
            onClick={limparFormulario}
          >
            Limpar formulário
          </button>
        </div>
      </FormSection>

      <FormSection title="Qualificação">
        <FormField label="Nome" required error={err('nome')} fieldKey="nome">
          <input className={inputCls} value={formData.nome || ''} onChange={onChange('nome')} />
        </FormField>
        <FormField label="Nacionalidade" required error={err('nacionalidade')} fieldKey="nacionalidade">
          <input
            className={inputCls}
            value={formData.nacionalidade || ''}
            onChange={onChange('nacionalidade')}
            maxLength={LIMITES_CAMPO_SD.nacionalidade}
          />
        </FormField>
        <FormField label="Estado civil" required error={err('estado_civil')} fieldKey="estado_civil">
          <select
            className={inputCls}
            style={optionStyle}
            value={estadoCivilKey}
            onChange={(e) => {
              const flexed = flexionarEstadoCivilSd(
                e.target.value,
                formData.nascido_a || '',
              )
              setField(setFormData, setFormErrors, 'estado_civil', flexed)
            }}
          >
            <option value="">Selecionar…</option>
            {ESTADO_CIVIL_SD_OPTS.map((o) => (
              <option key={o.key} value={o.key}>
                {o.label}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Profissão" required error={err('profissao')} fieldKey="profissao">
          <input
            className={inputCls}
            list="sd-profissao-sugestoes"
            value={formData.profissao || ''}
            onChange={(e) => {
              let v = e.target.value.slice(0, LIMITES_CAMPO_SD.profissao)
              const match = PROFISSAO_SD_SUGESTOES.find(
                (s) => s.label === v || s.m === v || s.f === v,
              )
              if (match) {
                v = flexionarProfissaoSd(match.m, formData.nascido_a || '')
              }
              setField(setFormData, setFormErrors, 'profissao', v)
            }}
            onBlur={() => {
              const v = String(formData.profissao || '').trim()
              if (!v) return
              const flexed = flexionarProfissaoSd(v, formData.nascido_a || '')
              if (flexed !== v) {
                setField(setFormData, setFormErrors, 'profissao', flexed)
              }
            }}
            maxLength={LIMITES_CAMPO_SD.profissao}
            autoComplete="off"
          />
          <datalist id="sd-profissao-sugestoes">
            {PROFISSAO_SD_SUGESTOES.map((s) => (
              <option key={s.m} value={s.label} />
            ))}
          </datalist>
        </FormField>
        <FormField label="Nascido/a" required error={err('nascido_a')} fieldKey="nascido_a">
          <select
            className={inputCls}
            style={optionStyle}
            value={formData.nascido_a || ''}
            onChange={(e) => {
              const v = e.target.value
              aplicarConcordancia(v)
              if (v) {
                queueMicrotask(() => nascimentoRef.current?.focus())
              }
            }}
          >
            <option value="">Selecionar…</option>
            <option value="nascido">nascido</option>
            <option value="nascida">nascida</option>
          </select>
        </FormField>
        <FormField label="Nascimento" required error={err('nascimento')} fieldKey="nascimento">
          <input
            ref={nascimentoRef}
            className={inputCls}
            placeholder="DD/MM/AAAA"
            inputMode="numeric"
            maxLength={10}
            value={formData.nascimento || ''}
            onChange={onChange('nascimento')}
            onBlur={onBlurData('nascimento')}
          />
        </FormField>
        <FormField label="RG" required error={err('rg')} fieldKey="rg">
          <input className={inputCls} value={formData.rg || ''} onChange={onChange('rg')} />
        </FormField>
        <FormField label="CPF" required error={err('cpf')} fieldKey="cpf">
          <input className={inputCls} value={formData.cpf || ''} onChange={onChange('cpf')} />
        </FormField>
        <FormField label="Endereço completo" required error={err('endereco_completo')} fieldKey="endereco_completo">
          <textarea className={inputCls} rows={2} value={formData.endereco_completo || ''} onChange={onChange('endereco_completo')} />
        </FormField>
        <FormField label="Subseção judiciária / UF" required error={err('subsecao_judiciaria')} fieldKey="subsecao_judiciaria">
          <input
            className={inputCls}
            value={formData.subsecao_judiciaria || ''}
            onChange={onChange('subsecao_judiciaria')}
            maxLength={LIMITES_CAMPO_SD.subsecao_judiciaria}
          />
        </FormField>
        <p className={labelMuted}>Anexo §6 — Identificação e representação (opcionais):</p>
        <FormField label="comunidade">
          <input className={inputCls} value={formData.comunidade || ''} onChange={onChange('comunidade')} />
        </FormField>
        <FormField label="procuração">
          <input
            className={inputCls}
            value={formData.procuracao || ''}
            onChange={onChange('procuracao')}
            placeholder="Existência/poderes (se vazio e sem «poderes conforme procuração»: [PENDENTE])"
          />
        </FormField>
        <FormField label="contrato">
          <input
            className={inputCls}
            value={formData.contrato || ''}
            onChange={onChange('contrato')}
            placeholder="Existência/validade do contrato de honorários"
          />
        </FormField>
        <FormField label="situação econômica">
          <input className={inputCls} value={formData.situacao_economica || ''} onChange={onChange('situacao_economica')} />
        </FormField>
      </FormSection>

      <FormSection title="Administrativo">
        <FormField label="Protocolo" error={err('protocolo')} fieldKey="protocolo">
          <input className={inputCls} value={formData.protocolo || ''} onChange={onChange('protocolo')} />
        </FormField>
        <FormField label="DER" error={err('der')} fieldKey="der">
          <input className={inputCls} placeholder="DD/MM/AAAA" inputMode="numeric" maxLength={10} value={formData.der || ''} onChange={onChange('der')} onBlur={onBlurData('der')} />
        </FormField>
        <FormField
          label={
            !String(formData.houve_recurso || '').trim()
              ? 'Houve recurso? [PENDENTE]'
              : 'Houve recurso?'
          }
          error={err('houve_recurso')}
          fieldKey="houve_recurso"
        >
          <select className={inputCls} style={optionStyle} value={formData.houve_recurso || ''} onChange={onChange('houve_recurso')}>
            <option value="">[PENDENTE] — Selecione</option>
            <option value="sim">Sim</option>
            <option value="nao">Não</option>
          </select>
        </FormField>
        {formData.houve_recurso === 'sim' ? (
          <>
            <FormField label="Nº do recurso" error={err('numero_recurso')} fieldKey="numero_recurso">
              <input className={inputCls} value={formData.numero_recurso || ''} onChange={onChange('numero_recurso')} />
            </FormField>
            <FormField label="Data do recurso" error={err('data_recurso')} fieldKey="data_recurso">
              <input className={inputCls} placeholder="DD/MM/AAAA" inputMode="numeric" maxLength={10} value={formData.data_recurso || ''} onChange={onChange('data_recurso')} onBlur={onBlurData('data_recurso')} />
            </FormField>
            <FormField label="Data da decisão recursal" error={err('data_decisao_recursal')} fieldKey="data_decisao_recursal">
              <input className={inputCls} placeholder="DD/MM/AAAA" inputMode="numeric" maxLength={10} value={formData.data_decisao_recursal || ''} onChange={onChange('data_decisao_recursal')} onBlur={onBlurData('data_decisao_recursal')} />
            </FormField>
          </>
        ) : null}
        <FormField label="Data do indeferimento" error={err('data_indeferimento')} fieldKey="data_indeferimento">
          <input className={inputCls} placeholder="DD/MM/AAAA" inputMode="numeric" maxLength={10} value={formData.data_indeferimento || ''} onChange={onChange('data_indeferimento')} onBlur={onBlurData('data_indeferimento')} />
        </FormField>
        <FormField label="Data extrato Portal da Transparência" error={err('data_extrato_portal')} fieldKey="data_extrato_portal">
          <input className={inputCls} placeholder="DD/MM/AAAA" inputMode="numeric" maxLength={10} value={formData.data_extrato_portal || ''} onChange={onChange('data_extrato_portal')} onBlur={onBlurData('data_extrato_portal')} />
        </FormField>
        <FormField label="Períodos de benefícios anteriores" error={err('periodos_beneficios_anteriores')} fieldKey="periodos_beneficios_anteriores">
          <input className={inputCls} value={formData.periodos_beneficios_anteriores || ''} onChange={onChange('periodos_beneficios_anteriores')} />
        </FormField>
        <p className={labelMuted}>Ciclo anterior (opcional):</p>
        <FormField label="Nº de parcelas (ciclo anterior)">
          <input className={inputCls} value={formData.numero_parcelas_ciclo_anterior || ''} onChange={onChange('numero_parcelas_ciclo_anterior')} />
        </FormField>
        <FormField label="Valor unitário (ciclo anterior)">
          <input className={inputCls} value={formData.valor_unitario_ciclo_anterior || ''} onChange={onChange('valor_unitario_ciclo_anterior')} />
        </FormField>
        <FormField label="Valor total (ciclo anterior)">
          <input className={inputCls} value={formData.valor_total_ciclo_anterior || ''} onChange={onChange('valor_total_ciclo_anterior')} />
        </FormField>
        <FormField label="Valor já recebido no ciclo atual (abatimento)">
          <input className={inputCls} value={formData.valor_ja_recebido || ''} onChange={onChange('valor_ja_recebido')} placeholder="0,00" />
        </FormField>
        <p className={labelMuted}>Anexo §6 — Procedimento (opcionais):</p>
        <FormField label="documentos apresentados">
          <textarea className={inputCls} rows={2} value={formData.documentos_apresentados || ''} onChange={onChange('documentos_apresentados')} />
        </FormField>
        <FormField label="motivo efetivo da negativa">
          <textarea className={inputCls} rows={2} value={formData.motivo_efetivo_negativa || ''} onChange={onChange('motivo_efetivo_negativa')} />
        </FormField>
      </FormSection>

      <FormSection title="Registros profissionais / territoriais">
        <FormField label="Ano domicílio eleitoral" error={err('anos_domicilio_eleitoral')} fieldKey="anos_domicilio_eleitoral">
          <input className={inputCls} placeholder="AAAA" inputMode="numeric" maxLength={4} value={formData.anos_domicilio_eleitoral || ''} onChange={onChange('anos_domicilio_eleitoral')} onBlur={onBlurAno('anos_domicilio_eleitoral')} />
        </FormField>
        <FormField label="Ano colônia" error={err('anos_colonia')} fieldKey="anos_colonia">
          <input className={inputCls} placeholder="AAAA" inputMode="numeric" maxLength={4} value={formData.anos_colonia || ''} onChange={onChange('anos_colonia')} onBlur={onBlurAno('anos_colonia')} />
        </FormField>
        <FormField label="Ano CEI" error={err('anos_cei')} fieldKey="anos_cei">
          <input className={inputCls} placeholder="AAAA" inputMode="numeric" maxLength={4} value={formData.anos_cei || ''} onChange={onChange('anos_cei')} onBlur={onBlurAno('anos_cei')} />
        </FormField>
        <FormField label="Ano RGP" error={err('anos_rgp')} fieldKey="anos_rgp">
          <input className={inputCls} placeholder="AAAA" inputMode="numeric" maxLength={4} value={formData.anos_rgp || ''} onChange={onChange('anos_rgp')} onBlur={onBlurAno('anos_rgp')} />
        </FormField>
        <FormField label="Colônia" error={err('colonia')} fieldKey="colonia">
          <input
            className={inputCls}
            value={formData.colonia || ''}
            onChange={onChange('colonia')}
            maxLength={LIMITES_CAMPO_SD.colonia}
          />
        </FormField>
        <FormField label="Data certificado MPA" error={err('data_certificado_mpa')} fieldKey="data_certificado_mpa">
          <input className={inputCls} placeholder="DD/MM/AAAA" inputMode="numeric" maxLength={10} value={formData.data_certificado_mpa || ''} onChange={onChange('data_certificado_mpa')} onBlur={onBlurData('data_certificado_mpa')} />
        </FormField>
        <FormField label="Data CadÚnico" error={err('data_cadunico')} fieldKey="data_cadunico">
          <input className={inputCls} placeholder="DD/MM/AAAA" inputMode="numeric" maxLength={10} value={formData.data_cadunico || ''} onChange={onChange('data_cadunico')} onBlur={onBlurData('data_cadunico')} />
        </FormField>
        <FormField label="Data CEI" error={err('data_cei')} fieldKey="data_cei">
          <input className={inputCls} placeholder="DD/MM/AAAA" inputMode="numeric" maxLength={10} value={formData.data_cei || ''} onChange={onChange('data_cei')} onBlur={onBlurData('data_cei')} />
        </FormField>
        <FormField label="Data RGP" error={err('data_rgp')} fieldKey="data_rgp">
          <input className={inputCls} placeholder="DD/MM/AAAA" inputMode="numeric" maxLength={10} value={formData.data_rgp || ''} onChange={onChange('data_rgp')} onBlur={onBlurData('data_rgp')} />
        </FormField>
        <FormField label="Nº RGP" error={err('numero_rgp')} fieldKey="numero_rgp">
          <input
            className={inputCls}
            value={formData.numero_rgp || ''}
            onChange={onChange('numero_rgp')}
            maxLength={LIMITES_CAMPO_SD.numero_rgp}
          />
        </FormField>
        <FormField label="Município / comunidade" error={err('municipio_comunidade')} fieldKey="municipio_comunidade">
          <input
            className={inputCls}
            value={formData.municipio_comunidade || ''}
            onChange={onChange('municipio_comunidade')}
            maxLength={LIMITES_CAMPO_SD.municipio_comunidade}
          />
        </FormField>
        <FormField label="Data domicílio eleitoral" error={err('data_domicilio_eleitoral')} fieldKey="data_domicilio_eleitoral">
          <input className={inputCls} placeholder="DD/MM/AAAA" inputMode="numeric" maxLength={10} value={formData.data_domicilio_eleitoral || ''} onChange={onChange('data_domicilio_eleitoral')} onBlur={onBlurData('data_domicilio_eleitoral')} />
        </FormField>
        <p className={labelMuted}>Anexo §6 — Registros e provas (opcionais):</p>
        <FormField label="REAP">
          <select className={inputCls} style={optionStyle} value={formData.reap || ''} onChange={onChange('reap')}>
            <option value="">Selecione</option>
            <option value="sim">Sim</option>
            <option value="nao">Não</option>
          </select>
        </FormField>
        <FormField label="REAP (data)">
          <input className={inputCls} placeholder="DD/MM/AAAA" inputMode="numeric" maxLength={10} value={formData.data_reap || ''} onChange={onChange('data_reap')} onBlur={onBlurData('data_reap')} />
        </FormField>
        <FormField label="DAEs">
          <select className={inputCls} style={optionStyle} value={formData.daes || ''} onChange={onChange('daes')}>
            <option value="">Selecione</option>
            <option value="sim">Sim</option>
            <option value="nao">Não</option>
          </select>
        </FormField>
        <FormField label="DAEs (data)">
          <input className={inputCls} placeholder="DD/MM/AAAA" inputMode="numeric" maxLength={10} value={formData.data_daes || ''} onChange={onChange('data_daes')} onBlur={onBlurData('data_daes')} />
        </FormField>
        <FormField label="questionário judicial">
          <select className={inputCls} style={optionStyle} value={formData.questionario_judicial || ''} onChange={onChange('questionario_judicial')}>
            <option value="">Selecione</option>
            <option value="sim">Sim</option>
            <option value="nao">Não</option>
          </select>
        </FormField>
        <FormField label="questionário judicial (data)">
          <input className={inputCls} placeholder="DD/MM/AAAA" inputMode="numeric" maxLength={10} value={formData.data_questionario_judicial || ''} onChange={onChange('data_questionario_judicial')} onBlur={onBlurData('data_questionario_judicial')} />
        </FormField>
        <FormField label="CNIS/CTPS">
          <select className={inputCls} style={optionStyle} value={formData.cnis_ctps || ''} onChange={onChange('cnis_ctps')}>
            <option value="">Selecione</option>
            <option value="sim">Sim</option>
            <option value="nao">Não</option>
          </select>
        </FormField>
        <FormField label="biometria">
          <select className={inputCls} style={optionStyle} value={formData.biometria || ''} onChange={onChange('biometria')}>
            <option value="">Selecione</option>
            <option value="sim">Sim</option>
            <option value="nao">Não</option>
          </select>
        </FormField>
        <FormField label="biometria (data)">
          <input className={inputCls} placeholder="DD/MM/AAAA" inputMode="numeric" maxLength={10} value={formData.data_biometria || ''} onChange={onChange('data_biometria')} onBlur={onBlurData('data_biometria')} />
        </FormField>
        <FormField label="documentação eleitoral">
          <select className={inputCls} style={optionStyle} value={formData.documentacao_eleitoral || ''} onChange={onChange('documentacao_eleitoral')}>
            <option value="">Selecione</option>
            <option value="sim">Sim</option>
            <option value="nao">Não</option>
          </select>
        </FormField>
        <FormField label="residência">
          <select className={inputCls} style={optionStyle} value={formData.residencia || ''} onChange={onChange('residencia')}>
            <option value="">Selecione</option>
            <option value="sim">Sim (comprovante juntado)</option>
            <option value="nao">Não</option>
          </select>
        </FormField>
        <FormField label="provas adicionais com datas">
          <textarea className={inputCls} rows={2} value={formData.provas_adicionais || ''} onChange={onChange('provas_adicionais')} />
        </FormField>
      </FormSection>

      <FormSection title="Variantes 3.3 / 3.4">
        <FormField label="3.3 Vínculo territorial" error={err('variante_33')} fieldKey="variante_33">
          <select className={inputCls} style={optionStyle} value={formData.variante_33 || ''} onChange={onChange('variante_33')}>
            <option value="">Selecione</option>
            <option value="A">A — Mora e vota na comunidade rural</option>
            <option value="B">B — Mora na comunidade e vota na cidade</option>
          </select>
        </FormField>
        {formData.variante_33 === 'B' ? (
          <>
            <FormField label="Município/UF eleitoral" error={err('municipio_uf_eleitoral')} fieldKey="municipio_uf_eleitoral">
              <input
                className={inputCls}
                value={formData.municipio_uf_eleitoral || ''}
                onChange={onChange('municipio_uf_eleitoral')}
                maxLength={LIMITES_CAMPO_SD.municipio_uf_eleitoral}
              />
            </FormField>
            <FormField label="Nome da comunidade" error={err('nome_comunidade')} fieldKey="nome_comunidade">
              <input className={inputCls} value={formData.nome_comunidade || ''} onChange={onChange('nome_comunidade')} />
            </FormField>
            <FormField label="Justificativa do questionário" error={err('justificativa_33')} fieldKey="justificativa_33">
              <textarea className={inputCls} rows={2} value={formData.justificativa_33 || ''} onChange={onChange('justificativa_33')} />
            </FormField>
          </>
        ) : null}
        <FormField label="Complemento territorial (advogado)">
          <textarea className={inputCls} rows={2} value={formData.complemento_territorial || ''} onChange={onChange('complemento_territorial')} />
        </FormField>
        <FormField label="outras atividades ou rendas relevantes">
          <textarea className={inputCls} rows={2} value={formData.outras_atividades_rendas || ''} onChange={onChange('outras_atividades_rendas')} />
        </FormField>
        <FormField label="3.4 Histórico laboral" error={err('variante_34')} fieldKey="variante_34">
          <select className={inputCls} style={optionStyle} value={formData.variante_34 || ''} onChange={onChange('variante_34')}>
            <option value="">Selecione</option>
            <option value="A">A — Sem vínculos registrados</option>
            <option value="B">B — Vínculos pretéritos encerrados</option>
            <option value="OUTRA">Outra situação (exige análise individual)</option>
          </select>
        </FormField>
        {formData.variante_34 === 'B' ? (
          <>
            <FormField label="Data fim do vínculo" error={err('data_fim_vinculo')} fieldKey="data_fim_vinculo">
              <input className={inputCls} placeholder="DD/MM/AAAA" inputMode="numeric" maxLength={10} value={formData.data_fim_vinculo || ''} onChange={onChange('data_fim_vinculo')} onBlur={onBlurData('data_fim_vinculo')} />
            </FormField>
            <FormField label="Data de retorno à pesca" error={err('data_retorno')} fieldKey="data_retorno">
              <input className={inputCls} placeholder="DD/MM/AAAA" inputMode="numeric" maxLength={10} value={formData.data_retorno || ''} onChange={onChange('data_retorno')} onBlur={onBlurData('data_retorno')} />
            </FormField>
          </>
        ) : null}
      </FormSection>

      <FormSection title="Notificação orçamentária / perfil">
        <FormField label="Tem notificação orçamentária?" error={err('tem_notificacao_orcamentaria')} fieldKey="tem_notificacao_orcamentaria">
          <select className={inputCls} style={optionStyle} value={formData.tem_notificacao_orcamentaria || ''} onChange={onChange('tem_notificacao_orcamentaria')}>
            <option value="">Selecione</option>
            <option value="sim">Sim (mantém capítulo X)</option>
            <option value="nao">Não (remove capítulo X e renumerar)</option>
          </select>
        </FormField>
        {formData.tem_notificacao_orcamentaria === 'sim' ? (
          <FormField label="Data da notificação" error={err('data_notificacao_orcamentaria')} fieldKey="data_notificacao_orcamentaria">
            <input className={inputCls} placeholder="DD/MM/AAAA" inputMode="numeric" maxLength={10} value={formData.data_notificacao_orcamentaria || ''} onChange={onChange('data_notificacao_orcamentaria')} onBlur={onBlurData('data_notificacao_orcamentaria')} />
          </FormField>
        ) : null}
        <FormField label="Perfil de compreensão (Se Sim: 6.3 compreensão; Se Não: renumera 6.3→confirmação)">
          <select className={inputCls} style={optionStyle} value={formData.perfil_compreensao || 'nao'} onChange={onChange('perfil_compreensao')}>
            <option value="sim">Sim</option>
            <option value="nao">Não</option>
          </select>
        </FormField>
        <FormField label="Percentual honorários (pedido p) — opcional; padrão V3: 30%" error={err('percentual_honorarios')} fieldKey="percentual_honorarios">
          <input className={inputCls} value={formData.percentual_honorarios || ''} onChange={onChange('percentual_honorarios')} placeholder="Em branco = 30% (padrão V3)" />
        </FormField>
      </FormSection>

      <FormSection title="Textos do advogado (obrigatórios)">
        <p className={labelMuted}>
          A IA não escreve nem altera estes campos. Se vazios, a geração é bloqueada.
          {sugestaoIaHabilitada ? null : ' Sugestão por IA desligada.'}
        </p>
        <FormField label="Entrevista integral" error={err('entrevista_integral')} fieldKey="entrevista_integral">
          <textarea
            className={inputCls}
            rows={8}
            placeholder="Uma pergunta/resposta por parágrafo, na ordem original."
            value={formData.entrevista_integral || ''}
            onChange={onChange('entrevista_integral')}
          />
        </FormField>
        <FormField
          label="Teses individualizadas"
          error={err('teses_individualizadas')}
          fieldKey="teses_individualizadas"
        >
          <textarea className={inputCls} rows={5} value={formData.teses_individualizadas || ''} onChange={onChange('teses_individualizadas')} />
        </FormField>
        <FormField
          label="Síntese das respostas favoráveis"
          error={err('sintese_respostas_favoraveis')}
          fieldKey="sintese_respostas_favoraveis"
        >
          <textarea className={inputCls} rows={5} value={formData.sintese_respostas_favoraveis || ''} onChange={onChange('sintese_respostas_favoraveis')} />
        </FormField>
        <p className={labelMuted}>Anexo §6 — Entrevista (opcionais, quando conhecidos):</p>
        <FormField label="comparecimento">
          <select className={inputCls} style={optionStyle} value={formData.comparecimento_entrevista || ''} onChange={onChange('comparecimento_entrevista')}>
            <option value="">Selecione</option>
            <option value="sim">Sim</option>
            <option value="nao">Não</option>
            <option value="presencial">Presencial</option>
            <option value="remota">Remota / eletrônica</option>
          </select>
        </FormField>
        <FormField label="perfil de alfabetização">
          <select className={inputCls} style={optionStyle} value={formData.perfil_alfabetizacao || ''} onChange={onChange('perfil_alfabetizacao')}>
            <option value="">Selecione</option>
            <option value="analfabetismo">analfabetismo</option>
            <option value="analfabetismo_funcional">analfabetismo funcional</option>
            <option value="outro">outro</option>
          </select>
        </FormField>
        <FormField label="confirmação eletrônica">
          <input className={inputCls} value={formData.confirmacao_eletronica || ''} onChange={onChange('confirmacao_eletronica')} />
        </FormField>
        <FormField label="auxílio de terceiros">
          <input className={inputCls} value={formData.auxilio_terceiros_entrevista || ''} onChange={onChange('auxilio_terceiros_entrevista')} />
        </FormField>
        <FormField label="acesso digital">
          <textarea className={inputCls} rows={2} value={formData.acesso_digital || ''} onChange={onChange('acesso_digital')} placeholder="Limitações de transporte e internet, quando conhecidos" />
        </FormField>
      </FormSection>

      <FormSection title="Folha de rosto (mesmo questionário)">
        <p className={labelMuted}>
          Campos usados na folha individualizada. Se vazios, a prévia mostra [PENDENTE] e bloqueia a geração definitiva.
        </p>
        <FormField label="Perfil de escolaridade">
          <input
            className={inputCls}
            value={formData.perfil_escolaridade || ''}
            onChange={onChange('perfil_escolaridade')}
            placeholder="Ex.: ensino fundamental incompleto"
          />
        </FormField>
        <FormField label="Síntese dos indeferimentos">
          <textarea
            className={inputCls}
            rows={2}
            value={formData.sintese_indeferimentos || ''}
            onChange={onChange('sintese_indeferimentos')}
            placeholder="Ex.: o benefício foi indeferido"
          />
        </FormField>
        <FormField label="Poderes conforme procuração">
          <input
            className={inputCls}
            value={formData.poderes_procuracao || ''}
            onChange={onChange('poderes_procuracao')}
            placeholder="Ex.: com cláusula ad judicia et extra"
          />
        </FormField>
        <FormField label="Renúncia ao excedente (opcional)">
          <input
            className={inputCls}
            value={formData.renuncia_excedente || ''}
            onChange={onChange('renuncia_excedente')}
            placeholder="Padrão: Sim – limite do JEF"
          />
        </FormField>
        <p className={`${labelMuted} pt-1`}>
          Elementos probatórios na folha (marcar só o que existe no caso):
        </p>
        {(
          [
            ['prova_rgp', 'Registro Geral da Pesca'],
            ['prova_cei', 'Cadastro CEI'],
            ['prova_reap_daes', 'REAP 2025 e DAEs'],
            ['prova_historico_sd', 'Histórico de seguro-defeso'],
            ['prova_cnis_ctps', 'CNIS e CTPS Digital'],
            ['prova_cadunico', 'Cadastro Único'],
            ['prova_eleitoral_territorial', 'Documentação eleitoral e territorial'],
            ['prova_administrativa', 'Documentação administrativa'],
          ] as const
        ).map(([key, label]) => (
          <FormField key={key} label={label}>
            <select
              className={inputCls}
              style={optionStyle}
              value={formData[key] || ''}
              onChange={onChange(key)}
            >
              <option value="">Inferir dos dados (conservador)</option>
              <option value="sim">Presente [x]</option>
              <option value="nao">Ausente [ ]</option>
            </select>
          </FormField>
        ))}
      </FormSection>

      <FormSection title="Figuras (prints do cliente)">
        <p className={labelMuted}>
          Anexe os prints da decisão de indeferimento e da decisão recursal do próprio cliente.
          Armazenamento privado (URL assinada). Sem anexo, a peça sai sem a figura e com aviso.
        </p>
        {figErro ? <p className="text-sm text-red-500">{figErro}</p> : null}
        <FormField label="Figura 01 — indeferimento">
          <input
            type="file"
            accept="image/*"
            disabled={uploadingFig === '01'}
            onChange={(e) => void uploadFigura('01', e.target.files?.[0] || null)}
          />
          {formData.figura_01_src ? (
            <p className={labelMuted}>Anexada.</p>
          ) : null}
        </FormField>
        <FormField label="Figura 02 — decisão recursal">
          <input
            type="file"
            accept="image/*"
            disabled={uploadingFig === '02'}
            onChange={(e) => void uploadFigura('02', e.target.files?.[0] || null)}
          />
          {formData.figura_02_src ? (
            <p className={labelMuted}>Anexada.</p>
          ) : null}
        </FormField>
      </FormSection>

      {showFooter && onGerar ? (
        <div className="pt-2">
          <button
            type="button"
            disabled={gerando}
            onClick={onGerar}
            className="rounded-md bg-amber-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {gerando ? 'Gerando…' : 'Gerar petição Seguro-Defeso'}
          </button>
        </div>
      ) : null}
    </div>
  )
}

