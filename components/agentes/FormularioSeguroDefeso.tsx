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
  type Ref,
  type SetStateAction,
} from 'react'
import { FormSection, FormField } from '@/components/ia/peticao/form'
import {
  StatusAnimado,
  ETAPAS_GERAR_PETICAO,
} from '@/components/ui/StatusAnimado'
import {
  ClienteCombobox,
  type ClienteComboboxHandle,
} from '@/components/clientes/ClienteCombobox'
import { CampoData } from '@/components/agentes/CampoData'
import { CampoSubsecaoBusca } from '@/components/agentes/CampoSubsecaoBusca'
import { CAMPOS_ANO_SEGURO_DEFESO } from '@/lib/seguro-defeso/validar'
import {
  ESTADO_CIVIL_SD_OPTS,
  LIMITES_CAMPO_SD,
  PROFISSAO_SD_SUGESTOES,
  estadoCivilKeyFromValor,
  flexionarEstadoCivilSd,
  flexionarNacionalidadeSd,
  flexionarProfissaoSd,
  formSdTemPreenchimento,
  gravarRascunhoSd,
  lerRascunhoSdAtivo,
  limparRascunhoSd,
  novoDraftIdSd,
} from '@/lib/seguro-defeso/form-helpers'
import {
  calcularValorTotalCicloAnterior,
  CAMPOS_FIXOS_PREFS_SD,
  extrairAnoDeDataBr,
  gravarPrefsFixasSd,
  lerPrefsFixasSd,
  MAPA_DATA_PARA_ANO_SD,
  MAPA_DATA_PARA_PROVA_SD,
  mascaraMoedaBr,
  mascaraProtocoloSd,
  montarEnderecoDeViaCep,
  parsePercentualHonorariosSd,
  payloadClienteDoFormSd,
  PROVAS_FOLHA_KEYS_SD,
  sugerirMunicipioComunidade,
  sugerirSubsecaoDoEndereco,
} from '@/lib/seguro-defeso/auto-preenchimento'
import { mascaraCEP } from '@/lib/formatar-endereco'
import {
  mascaraAno,
  mascaraCPF,
  validarAno,
  validarDataPeticao,
} from '@/lib/validar-form-peticao'
import { buscarEnderecoViaCep } from '@/lib/viacep'
import { uploadAnexo } from '@/lib/anexos/upload'
import { createClientComponentClient } from '@/lib/supabase/client'
import { asDbPatch } from '@/lib/supabase/as-db-patch'
import { AGENT_SEGURO_DEFESO } from '@/lib/seguro-defeso/constantes'
import { CampoPosicaoFolhaRosto } from '@/components/peticao/CampoPosicaoFolhaRosto'
import { CampoTextoLongo, type EstadoSugestaoUi } from '@/components/ui/CampoTextoLongo'
import {
  chaveEstadoSugestao,
  lerEstadoSugestao,
} from '@/lib/agentes/sm-rural-campos'
import { sugestaoEfetivaCampo } from '@/lib/modelos-preenchimento/sugestao-campo'
import { useLawyerProfile } from '@/components/providers/ProfileProvider'
import {
  CHAVE_FORM_POSICAO_FOLHA,
  lerPosicaoPreferida,
} from '@/lib/folha-rosto/preferencia'

type ErrosFormulario = Record<string, string | undefined>

const SET_CAMPOS_ANO = new Set<string>(CAMPOS_ANO_SEGURO_DEFESO)
const ANO_NASC_FROM = 1930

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
  /** Id do advogado (prefs "Fixar para os próximos" no localStorage). */
  userId?: string | null
  /** Resumo pós-importação PDF: "N preenchidos, M para conferir". */
  resumoImportPdf?: { preenchidos: number; conferir: number; campos?: string[] } | null
  onDismissResumoImportPdf?: () => void
  /** Aba Editar / tela de resultado: sem rascunho local nem prefs automáticas. */
  desabilitarRascunho?: boolean
  /** Esconde seção Cliente (combobox / limpar / fixar). */
  ocultarSecaoCliente?: boolean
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
  userId = null,
  resumoImportPdf = null,
  onDismissResumoImportPdf,
  desabilitarRascunho = false,
  ocultarSecaoCliente = false,
}: FormularioSeguroDefesoProps) {
  const clienteRef = useRef<ClienteComboboxHandle>(null)
  const formRootRef = useRef<HTMLDivElement>(null)
  const nascimentoRef = useRef<HTMLInputElement>(null)
  const derRef = useRef<HTMLInputElement>(null)
  const draftIdRef = useRef<string>('')
  const prefsAplicadasRef = useRef(false)
  const rascunhoChecadoRef = useRef(false)
  const cepBuscadoRef = useRef<string>('')
  const [uploadingFig, setUploadingFig] = useState<'01' | '02' | null>(null)
  const [figErro, setFigErro] = useState<string | null>(null)
  const [avisoCadastro, setAvisoCadastro] = useState(false)
  const [avisoRascunho, setAvisoRascunho] = useState(false)
  const [fixFixar, setFormFixar] = useState(false)
  const [salvandoCliente, setSalvandoCliente] = useState(false)
  const [cepStatus, setCepStatus] = useState<string | null>(null)
  const { lawyer } = useLawyerProfile()
  const posicaoFolhaAplicadaRef = useRef(false)

  function sugestaoSd(campo: string): string {
    return sugestaoEfetivaCampo(formData, campo, '')
  }

  function setEstadoSugestaoSd(campo: string, estado: EstadoSugestaoUi) {
    setFormData(prev => ({ ...prev, [chaveEstadoSugestao(campo)]: estado }))
  }

  function restaurarSd(campo: string) {
    const t = sugestaoSd(campo)
    if (!t) return
    setField(setFormData, setFormErrors, campo, t)
    setEstadoSugestaoSd(campo, 'intacta')
  }

  // TODO-INTEGRACAO: sugestão por IA para entrevista/teses/síntese — desligada por padrão.
  const sugestaoIaHabilitada = false

  useEffect(() => {
    if (posicaoFolhaAplicadaRef.current) return
    if (String(formData[CHAVE_FORM_POSICAO_FOLHA] || '').trim()) {
      posicaoFolhaAplicadaRef.current = true
      return
    }
    const padrao = lerPosicaoPreferida({ lawyer })
    posicaoFolhaAplicadaRef.current = true
    setFormData((prev) => {
      if (String(prev[CHAVE_FORM_POSICAO_FOLHA] || '').trim()) return prev
      return { ...prev, [CHAVE_FORM_POSICAO_FOLHA]: padrao }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pref. uma vez ao carregar advogado
  }, [lawyer, setFormData])

  // Rascunho automático (sem CPF em texto aberto).
  useEffect(() => {
    if (desabilitarRascunho) return
    if (!draftIdRef.current) {
      draftIdRef.current = formData._draft_id || novoDraftIdSd()
      if (!formData._draft_id) {
        setFormData((prev) =>
          prev._draft_id ? prev : { ...prev, _draft_id: draftIdRef.current },
        )
      }
    }
  }, [desabilitarRascunho, formData._draft_id, setFormData])

  useEffect(() => {
    if (formData._preenchido_cadastro === '1') {
      setAvisoCadastro(true)
    }
  }, [formData._preenchido_cadastro])

  // Restaurar rascunho ativo (aviso descartar).
  useEffect(() => {
    if (desabilitarRascunho) return
    if (rascunhoChecadoRef.current) return
    rascunhoChecadoRef.current = true
    try {
      const ativo = lerRascunhoSdAtivo(AGENT_SEGURO_DEFESO)
      if (!ativo?.formData) return
      if (formSdTemPreenchimento(formData)) return
      if (!formSdTemPreenchimento(ativo.formData)) return
      setFormData((prev) => ({
        ...prev,
        ...ativo.formData,
        _draft_id: ativo.draftId || prev._draft_id || novoDraftIdSd(),
      }))
      draftIdRef.current = ativo.draftId || draftIdRef.current
      if (ativo.selectedClientId) onSelecionarCliente(ativo.selectedClientId)
      setAvisoRascunho(true)
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só na montagem
  }, [desabilitarRascunho])

  // Prefs fixas do advogado (procuração, colônia, subseção…).
  useEffect(() => {
    if (desabilitarRascunho) return
    if (prefsAplicadasRef.current || !userId) return
    prefsAplicadasRef.current = true
    const prefs = lerPrefsFixasSd(userId)
    if (!Object.keys(prefs).length) return
    setFormData((prev) => {
      const next = { ...prev }
      for (const k of CAMPOS_FIXOS_PREFS_SD) {
        const v = prefs[k]
        if (v && !String(prev[k] || '').trim()) next[k] = v
      }
      return next
    })
  }, [desabilitarRascunho, userId, setFormData])

  useEffect(() => {
    if (desabilitarRascunho) return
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
  }, [desabilitarRascunho, formData, selectedClientId])

  // Anos derivados das datas (não sobrescreve se o usuário editou o ano).
  useEffect(() => {
    setFormData((prev) => {
      let changed = false
      const next = { ...prev }
      for (const { dataKey, anoKey, manualFlag } of MAPA_DATA_PARA_ANO_SD) {
        if (prev[manualFlag] === '1') continue
        const ano = extrairAnoDeDataBr(prev[dataKey] || '')
        if (!ano) continue
        if (prev[anoKey] === ano) continue
        next[anoKey] = ano
        changed = true
      }
      return changed ? next : prev
    })
  }, [
    formData.data_cei,
    formData.data_rgp,
    formData.data_domicilio_eleitoral,
    formData.data_certificado_mpa,
    setFormData,
  ])

  // Provas: data preenchida → "sim" (existe), sem mexer na lógica de geração.
  useEffect(() => {
    setFormData((prev) => {
      let changed = false
      const next = { ...prev }
      for (const { dataKey, provaKey } of MAPA_DATA_PARA_PROVA_SD) {
        if (!String(prev[dataKey] || '').trim()) continue
        if (prev[provaKey] === 'sim' || prev[provaKey] === 'nao') continue
        next[provaKey] = 'sim'
        changed = true
      }
      return changed ? next : prev
    })
  }, [
    formData.data_rgp,
    formData.data_cei,
    formData.data_reap,
    formData.data_daes,
    formData.data_cadunico,
    formData.data_domicilio_eleitoral,
    setFormData,
  ])

  // Município/comunidade: sugerir se vazio.
  useEffect(() => {
    const sug = sugerirMunicipioComunidade({
      comunidade: formData.comunidade,
      cidade: formData.autor_municipio,
      uf: formData.autor_uf,
      atual: formData.municipio_comunidade,
    })
    if (!sug || String(formData.municipio_comunidade || '').trim()) return
    setField(setFormData, setFormErrors, 'municipio_comunidade', sug)
  }, [
    formData.comunidade,
    formData.autor_municipio,
    formData.autor_uf,
    formData.municipio_comunidade,
    setFormData,
    setFormErrors,
  ])

  // Subseção sugerida pelo endereço (só se vazia).
  useEffect(() => {
    if (String(formData.subsecao_judiciaria || '').trim()) return
    const sub = sugerirSubsecaoDoEndereco(
      formData.autor_municipio || '',
      formData.autor_uf || '',
    )
    if (!sub) return
    setField(setFormData, setFormErrors, 'subsecao_judiciaria', sub)
  }, [
    formData.autor_municipio,
    formData.autor_uf,
    formData.subsecao_judiciaria,
    setFormData,
    setFormErrors,
  ])

  // Valor total = parcelas × unitário (para se o usuário editar o total).
  useEffect(() => {
    if (formData._valor_total_manual === '1') return
    const total = calcularValorTotalCicloAnterior(
      formData.numero_parcelas_ciclo_anterior || '',
      formData.valor_unitario_ciclo_anterior || '',
    )
    if (total == null) return
    if (formData.valor_total_ciclo_anterior === total) return
    setField(setFormData, setFormErrors, 'valor_total_ciclo_anterior', total)
  }, [
    formData.numero_parcelas_ciclo_anterior,
    formData.valor_unitario_ciclo_anterior,
    formData.valor_total_ciclo_anterior,
    formData._valor_total_manual,
    setFormData,
    setFormErrors,
  ])

  // Padrão valor já recebido.
  useEffect(() => {
    if (formData.valor_ja_recebido == null || formData.valor_ja_recebido === '') {
      setField(setFormData, setFormErrors, 'valor_ja_recebido', '0,00')
    }
  }, [formData.valor_ja_recebido, setFormData, setFormErrors])

  // TODO-INTEGRACAO: ViaCEP — só envia CEP; fallback silencioso.
  useEffect(() => {
    const cep = String(formData.autor_cep || formData.cep || '').trim()
    const digits = cep.replace(/\D/g, '')
    if (digits.length !== 8) {
      setCepStatus(null)
      return
    }
    if (cepBuscadoRef.current === digits) return
    const ac = new AbortController()
    const t = window.setTimeout(() => {
      void (async () => {
        try {
          setCepStatus('Buscando CEP…')
          const end = await buscarEnderecoViaCep(digits, { signal: ac.signal })
          if (ac.signal.aborted) return
          if (!end) {
            setCepStatus(null)
            return
          }
          cepBuscadoRef.current = digits
          const montado = montarEnderecoDeViaCep(end, {
            numero: formData.autor_numero,
          })
          setFormData((prev) => ({
            ...prev,
            ...montado,
            autor_cep: montado.autor_cep,
          }))
          setCepStatus(null)
        } catch {
          setCepStatus(null)
        }
      })()
    }, 400)
    return () => {
      ac.abort()
      window.clearTimeout(t)
    }
  }, [formData.autor_cep, formData.cep, formData.autor_numero, setFormData])

  const inputCls = isLight
    ? 'w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900'
    : 'w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white'

  const labelMuted = isLight ? 'text-gray-500 text-xs' : 'text-gray-400 text-xs'
  const anoNascTo = new Date().getFullYear()

  const onChange =
    (key: string) =>
    (
      e: React.ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) => {
      let v = e.target.value
      if (key === 'cpf') v = mascaraCPF(v)
      else if (key === 'autor_cep' || key === 'cep') v = mascaraCEP(v)
      else if (key === 'protocolo') v = mascaraProtocoloSd(v)
      else if (
        key === 'valor_unitario_ciclo_anterior' ||
        key === 'valor_total_ciclo_anterior' ||
        key === 'valor_ja_recebido'
      ) {
        v = mascaraMoedaBr(v)
      } else if (SET_CAMPOS_ANO.has(key)) {
        v = mascaraAno(v)
      }
      const lim =
        key in LIMITES_CAMPO_SD
          ? LIMITES_CAMPO_SD[key as keyof typeof LIMITES_CAMPO_SD]
          : undefined
      if (lim != null) v = v.slice(0, lim)

      if (SET_CAMPOS_ANO.has(key)) {
        const flag =
          MAPA_DATA_PARA_ANO_SD.find((m) => m.anoKey === key)?.manualFlag
        setFormData((prev) => ({
          ...prev,
          [key]: v,
          ...(flag ? { [flag]: '1' } : {}),
        }))
        setFormErrors((prev) => {
          if (!prev[key]) return prev
          const next = { ...prev }
          delete next[key]
          return next
        })
        return
      }

      if (key === 'valor_total_ciclo_anterior') {
        setFormData((prev) => ({
          ...prev,
          valor_total_ciclo_anterior: v,
          _valor_total_manual: '1',
        }))
        setFormErrors((prev) => {
          if (!prev[key]) return prev
          const next = { ...prev }
          delete next[key]
          return next
        })
        return
      }

      setField(setFormData, setFormErrors, key, v)
    }

  function setDataField(key: string, value: string) {
    setField(setFormData, setFormErrors, key, value)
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
    ).filter((el) => el.getAttribute('aria-hidden') !== 'true')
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
    const draftId = novoDraftIdSd()
    draftIdRef.current = draftId
    limparRascunhoSd(AGENT_SEGURO_DEFESO)
    setFormData({
      nacionalidade: 'brasileiro(a)',
      valor_ja_recebido: '0,00',
      perfil_compreensao: 'nao',
      _draft_id: draftId,
    })
    setFormErrors({})
    setAvisoCadastro(false)
    setAvisoRascunho(false)
    onLimparCliente?.()
  }

  function descartarRascunho() {
    if (
      !window.confirm(
        'Descartar o rascunho restaurado e limpar o formulário?',
      )
    ) {
      return
    }
    limparRascunhoSd(AGENT_SEGURO_DEFESO)
    const draftId = novoDraftIdSd()
    draftIdRef.current = draftId
    setFormData({
      nacionalidade: 'brasileiro(a)',
      valor_ja_recebido: '0,00',
      perfil_compreensao: 'nao',
      _draft_id: draftId,
    })
    setFormErrors({})
    setAvisoCadastro(false)
    setAvisoRascunho(false)
    onLimparCliente?.()
  }

  const onBlurData =
    (key: string) =>
    () => {
      const v = String(formData[key] || '').trim()
      if (!v) return
      const msg = validarDataPeticao(v, true, { permitirFuturo: false })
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

  function onBlurPercentual() {
    const raw = String(formData.percentual_honorarios || '').trim()
    if (!raw) return
    const parsed = parsePercentualHonorariosSd(raw)
    if (!parsed.ok) {
      setFormErrors((prev) => ({
        ...prev,
        percentual_honorarios: 'Digite só o número, ex.: 30',
      }))
      return
    }
    if (parsed.value != null) {
      setField(
        setFormData,
        setFormErrors,
        'percentual_honorarios',
        String(parsed.value).replace('.', ','),
      )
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

  async function salvarNoCadastroCliente() {
    if (!selectedClientId) {
      window.alert('Selecione um cliente cadastrado para salvar.')
      return
    }
    if (
      !window.confirm(
        'Atualizar o cadastro do cliente com os dados deste formulário?',
      )
    ) {
      return
    }
    setSalvandoCliente(true)
    try {
      const supabase = createClientComponentClient()
      const payload = payloadClienteDoFormSd(formData)
      const { error } = await supabase
        .from('clients')
        .update(asDbPatch<'clients'>(payload))
        .eq('id', selectedClientId)
      if (error) {
        window.alert(error.message || 'Não foi possível salvar no cadastro.')
        return
      }
      window.dispatchEvent(new CustomEvent('marple:profile-updated'))
    } catch (err) {
      window.alert(
        err instanceof Error ? err.message : 'Não foi possível salvar no cadastro.',
      )
    } finally {
      setSalvandoCliente(false)
    }
  }

  function marcarTodasProvas(valor: '' | 'sim' | 'nao') {
    setFormData((prev) => {
      const next = { ...prev }
      for (const k of PROVAS_FOLHA_KEYS_SD) next[k] = valor
      return next
    })
  }

  function toggleFixarPrefs(checked: boolean) {
    setFormFixar(checked)
    if (!checked || !userId) return
    try {
      gravarPrefsFixasSd(userId, formData)
    } catch {
      /* ignore */
    }
  }

  const err = (k: string) => formErrors[k]
  const estadoCivilKey = estadoCivilKeyFromValor(formData.estado_civil || '')
  const badgeCadastro =
    avisoCadastro && formData._preenchido_cadastro === '1'
      ? 'Preenchido do cadastro'
      : null

  function destaqueImport(fieldKey: string): string {
    if (!resumoImportPdf?.campos?.includes(fieldKey)) return ''
    return 'ring-1 ring-sky-400/50 rounded-lg'
  }

  function CampoDataSd({
    fieldKey,
    yearSelect,
    inputRef,
  }: {
    fieldKey: string
    yearSelect?: boolean
    inputRef?: Ref<HTMLInputElement>
  }) {
    return (
      <div className={destaqueImport(fieldKey) || undefined}>
        <CampoData
          className={inputCls}
          value={formData[fieldKey] || ''}
          onChange={(v) => setDataField(fieldKey, v)}
          onBlur={onBlurData(fieldKey)}
          inputRef={inputRef}
          yearSelectRange={
            yearSelect
              ? { from: ANO_NASC_FROM, to: anoNascTo }
              : undefined
          }
          aria-invalid={Boolean(err(fieldKey))}
        />
      </div>
    )
  }

  return (
    <div
      ref={formRootRef}
      className="space-y-4"
      onKeyDown={onEnterProximoCampo}
    >
      {!ocultarSecaoCliente ? (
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
        {avisoRascunho ? (
          <div
            className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs"
            style={{
              background: isLight ? 'rgba(234,179,8,0.12)' : 'rgba(234,179,8,0.15)',
              border: '1px solid rgba(234,179,8,0.45)',
              color: isLight ? '#854D0E' : '#FDE68A',
            }}
            role="status"
          >
            <span>Rascunho restaurado — descartar?</span>
            <button
              type="button"
              className="underline opacity-80 hover:opacity-100"
              onClick={descartarRascunho}
            >
              Descartar
            </button>
          </div>
        ) : null}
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
        {resumoImportPdf ? (
          <div
            className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs"
            style={{
              background: isLight ? 'rgba(59,130,246,0.1)' : 'rgba(59,130,246,0.15)',
              border: '1px solid rgba(59,130,246,0.35)',
              color: isLight ? '#1E40AF' : '#93C5FD',
            }}
            role="status"
          >
            <span>
              {resumoImportPdf.preenchidos} campos preenchidos,{' '}
              {resumoImportPdf.conferir} para conferir
            </span>
            <button
              type="button"
              className="underline opacity-80 hover:opacity-100"
              onClick={() => onDismissResumoImportPdf?.()}
            >
              Ok
            </button>
          </div>
        ) : null}
        <div className="mt-2 flex flex-wrap gap-3">
          <button
            type="button"
            className="text-xs font-medium underline"
            style={{ color: isLight ? '#6B7280' : '#9CA3AF' }}
            onClick={limparFormulario}
          >
            Limpar formulário
          </button>
          <button
            type="button"
            className="text-xs font-medium underline disabled:opacity-50"
            style={{ color: isLight ? '#6B7280' : '#9CA3AF' }}
            disabled={!selectedClientId || salvandoCliente}
            onClick={() => void salvarNoCadastroCliente()}
          >
            {salvandoCliente ? 'Salvando…' : 'Salvar no cadastro do cliente'}
          </button>
        </div>
        <label className={`mt-2 flex items-center gap-2 ${labelMuted}`}>
          <input
            type="checkbox"
            checked={fixFixar}
            onChange={(e) => toggleFixarPrefs(e.target.checked)}
          />
          Fixar para os próximos (procuração, contrato, situação econômica, colônia,
          subseção)
        </label>
      </FormSection>
      ) : null}

      <FormSection title="Qualificação">
        <FormField
          label={badgeCadastro ? `Nome (${badgeCadastro})` : 'Nome'}
          required
          error={err('nome')}
          fieldKey="nome"
          className={destaqueImport('nome')}
        >
          <input className={inputCls} value={formData.nome || ''} onChange={onChange('nome')} />
        </FormField>
        <FormField
          label={badgeCadastro ? `Nacionalidade (${badgeCadastro})` : 'Nacionalidade'}
          required
          error={err('nacionalidade')}
          fieldKey="nacionalidade"
        >
          <input
            className={inputCls}
            value={formData.nacionalidade || ''}
            onChange={onChange('nacionalidade')}
            maxLength={LIMITES_CAMPO_SD.nacionalidade}
          />
        </FormField>
        <FormField
          label={badgeCadastro ? `Estado civil (${badgeCadastro})` : 'Estado civil'}
          required
          error={err('estado_civil')}
          fieldKey="estado_civil"
        >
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
        <FormField
          label={badgeCadastro ? `Profissão (${badgeCadastro})` : 'Profissão'}
          required
          error={err('profissao')}
          fieldKey="profissao"
        >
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
        <FormField
          label={badgeCadastro ? `Nascido/a (${badgeCadastro})` : 'Nascido/a'}
          required
          error={err('nascido_a')}
          fieldKey="nascido_a"
        >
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
        <FormField
          label={badgeCadastro ? `Nascimento (${badgeCadastro})` : 'Nascimento'}
          required
          error={err('nascimento')}
          fieldKey="nascimento"
        >
          <CampoDataSd fieldKey="nascimento" yearSelect inputRef={nascimentoRef} />
        </FormField>
        <FormField
          label={badgeCadastro ? `RG (${badgeCadastro})` : 'RG'}
          required
          error={err('rg')}
          fieldKey="rg"
          help="Pontuação opcional"
        >
          <input className={inputCls} value={formData.rg || ''} onChange={onChange('rg')} />
        </FormField>
        <FormField
          label={badgeCadastro ? `CPF (${badgeCadastro})` : 'CPF'}
          required
          error={err('cpf')}
          fieldKey="cpf"
        >
          <input
            className={inputCls}
            value={formData.cpf || ''}
            onChange={onChange('cpf')}
            inputMode="numeric"
            placeholder="000.000.000-00"
          />
        </FormField>
        <FormField
          label={badgeCadastro ? `CEP (${badgeCadastro})` : 'CEP'}
          help={cepStatus || '(opcional — preenche endereço)'}
          fieldKey="autor_cep"
        >
          <input
            className={inputCls}
            value={formData.autor_cep || formData.cep || ''}
            onChange={onChange('autor_cep')}
            inputMode="numeric"
            placeholder="00000-000"
            maxLength={9}
          />
        </FormField>
        <FormField
          label={badgeCadastro ? `Endereço completo (${badgeCadastro})` : 'Endereço completo'}
          required
          error={err('endereco_completo')}
          fieldKey="endereco_completo"
        >
          <CampoTextoLongo
            className={`w-full ${inputCls}`}
            variante="curto"
            value={formData.endereco_completo || ''}
            onChange={onChange('endereco_completo')}
            spellCheck
          />
        </FormField>
        <FormField
          label={
            badgeCadastro
              ? `Subseção judiciária / UF (${badgeCadastro})`
              : 'Subseção judiciária / UF'
          }
          required
          error={err('subsecao_judiciaria')}
          fieldKey="subsecao_judiciaria"
        >
          <CampoSubsecaoBusca
            className={inputCls}
            value={formData.subsecao_judiciaria || ''}
            onChange={(v) =>
              setField(
                setFormData,
                setFormErrors,
                'subsecao_judiciaria',
                v.slice(0, LIMITES_CAMPO_SD.subsecao_judiciaria),
              )
            }
            maxLength={LIMITES_CAMPO_SD.subsecao_judiciaria}
            optionStyle={optionStyle}
            placeholder="Digite cidade ou UF (ex.: Pinheiro)"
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
        <FormField label="Protocolo" required error={err('protocolo')} fieldKey="protocolo">
          <input className={inputCls} value={formData.protocolo || ''} onChange={onChange('protocolo')} placeholder="Sem espaços" />
        </FormField>
        <FormField label="DER" required error={err('der')} fieldKey="der">
          <CampoDataSd fieldKey="der" inputRef={derRef} />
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
              <CampoDataSd fieldKey="data_recurso" />
            </FormField>
            <FormField label="Data da decisão recursal" error={err('data_decisao_recursal')} fieldKey="data_decisao_recursal">
              <CampoDataSd fieldKey="data_decisao_recursal" />
            </FormField>
          </>
        ) : null}
        <FormField label="Data do indeferimento" error={err('data_indeferimento')} fieldKey="data_indeferimento">
          <CampoDataSd fieldKey="data_indeferimento" />
        </FormField>
        <FormField label="Data extrato Portal da Transparência" error={err('data_extrato_portal')} fieldKey="data_extrato_portal">
          <CampoDataSd fieldKey="data_extrato_portal" />
        </FormField>
        <FormField label="Períodos de benefícios anteriores" error={err('periodos_beneficios_anteriores')} fieldKey="periodos_beneficios_anteriores">
          <input className={inputCls} value={formData.periodos_beneficios_anteriores || ''} onChange={onChange('periodos_beneficios_anteriores')} />
        </FormField>
        <p className={labelMuted}>Ciclo anterior (opcional):</p>
        <FormField label="Nº de parcelas (ciclo anterior) (opcional)">
          <input className={inputCls} value={formData.numero_parcelas_ciclo_anterior || ''} onChange={onChange('numero_parcelas_ciclo_anterior')} inputMode="numeric" />
        </FormField>
        <FormField label="Valor unitário (ciclo anterior) (opcional)">
          <input className={inputCls} value={formData.valor_unitario_ciclo_anterior || ''} onChange={onChange('valor_unitario_ciclo_anterior')} placeholder="0,00" inputMode="decimal" />
        </FormField>
        <FormField label="Valor total (ciclo anterior) (opcional)" help="Calculado automaticamente; edite para fixar">
          <input className={inputCls} value={formData.valor_total_ciclo_anterior || ''} onChange={onChange('valor_total_ciclo_anterior')} placeholder="0,00" inputMode="decimal" />
        </FormField>
        <FormField label="Valor já recebido no ciclo atual (abatimento) (opcional)">
          <input className={inputCls} value={formData.valor_ja_recebido || '0,00'} onChange={onChange('valor_ja_recebido')} placeholder="0,00" inputMode="decimal" />
        </FormField>
        <p className={labelMuted}>Anexo §6 — Procedimento (opcionais):</p>
        <FormField label="documentos apresentados">
          <CampoTextoLongo
            className={`w-full ${inputCls}`}
            variante="curto"
            value={formData.documentos_apresentados || ''}
            onChange={onChange('documentos_apresentados')}
            spellCheck
          />
        </FormField>
        <FormField label="motivo efetivo da negativa">
          <CampoTextoLongo
            className={`w-full ${inputCls}`}
            variante="curto"
            value={formData.motivo_efetivo_negativa || ''}
            onChange={onChange('motivo_efetivo_negativa')}
            spellCheck
          />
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
          <CampoDataSd fieldKey="data_certificado_mpa" />
        </FormField>
        <FormField label="Data CadÚnico" error={err('data_cadunico')} fieldKey="data_cadunico">
          <CampoDataSd fieldKey="data_cadunico" />
        </FormField>
        <FormField label="Data CEI" error={err('data_cei')} fieldKey="data_cei">
          <CampoDataSd fieldKey="data_cei" />
        </FormField>
        <FormField label="Data RGP" error={err('data_rgp')} fieldKey="data_rgp">
          <CampoDataSd fieldKey="data_rgp" />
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
          <CampoDataSd fieldKey="data_domicilio_eleitoral" />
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
          <CampoDataSd fieldKey="data_reap" />
        </FormField>
        <FormField label="DAEs">
          <select className={inputCls} style={optionStyle} value={formData.daes || ''} onChange={onChange('daes')}>
            <option value="">Selecione</option>
            <option value="sim">Sim</option>
            <option value="nao">Não</option>
          </select>
        </FormField>
        <FormField label="DAEs (data)">
          <CampoDataSd fieldKey="data_daes" />
        </FormField>
        <FormField label="questionário judicial">
          <select className={inputCls} style={optionStyle} value={formData.questionario_judicial || ''} onChange={onChange('questionario_judicial')}>
            <option value="">Selecione</option>
            <option value="sim">Sim</option>
            <option value="nao">Não</option>
          </select>
        </FormField>
        <FormField label="questionário judicial (data)">
          <CampoDataSd fieldKey="data_questionario_judicial" />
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
          <CampoDataSd fieldKey="data_biometria" />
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
        <FormField label="3.3 Vínculo territorial" required error={err('variante_33')} fieldKey="variante_33">
          <select
            className={inputCls}
            style={optionStyle}
            value={formData.variante_33 || ''}
            onChange={(e) => {
              onChange('variante_33')(e)
              queueMicrotask(() => {
                const root = formRootRef.current
                const next =
                  e.target.value === 'B'
                    ? root?.querySelector<HTMLElement>('[data-field="municipio_uf_eleitoral"] input')
                    : root?.querySelector<HTMLElement>('[data-field="variante_34"] select')
                next?.focus()
              })
            }}
          >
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
        <FormField label="3.4 Histórico laboral" required error={err('variante_34')} fieldKey="variante_34">
          <select
            className={inputCls}
            style={optionStyle}
            value={formData.variante_34 || ''}
            onChange={(e) => {
              onChange('variante_34')(e)
              queueMicrotask(() => {
                const root = formRootRef.current
                const next =
                  e.target.value === 'B'
                    ? root?.querySelector<HTMLElement>('[data-field="data_fim_vinculo"] input')
                    : root?.querySelector<HTMLElement>('[data-field="tem_notificacao_orcamentaria"] select')
                next?.focus()
              })
            }}
          >
            <option value="">Selecione</option>
            <option value="A">A — Sem vínculos registrados</option>
            <option value="B">B — Vínculos pretéritos encerrados</option>
            <option value="OUTRA">Outra situação (exige análise individual)</option>
          </select>
        </FormField>
        {formData.variante_34 === 'B' ? (
          <>
            <FormField label="Data fim do vínculo" error={err('data_fim_vinculo')} fieldKey="data_fim_vinculo">
              <CampoDataSd fieldKey="data_fim_vinculo" />
            </FormField>
            <FormField label="Data de retorno à pesca" error={err('data_retorno')} fieldKey="data_retorno">
              <CampoDataSd fieldKey="data_retorno" />
            </FormField>
          </>
        ) : null}
      </FormSection>

      <FormSection title="Notificação orçamentária / perfil">
        <FormField label="Tem notificação orçamentária?" required error={err('tem_notificacao_orcamentaria')} fieldKey="tem_notificacao_orcamentaria">
          <select
            className={inputCls}
            style={optionStyle}
            value={formData.tem_notificacao_orcamentaria || ''}
            onChange={(e) => {
              onChange('tem_notificacao_orcamentaria')(e)
              // Sem pré-seleção V3 — foca o próximo após escolher.
              queueMicrotask(() => {
                const root = formRootRef.current
                if (!root) return
                const el = root.querySelector<HTMLElement>(
                  e.target.value === 'sim'
                    ? '[data-field="data_notificacao_orcamentaria"] input'
                    : '[data-field="perfil_compreensao"] select, [data-field="percentual_honorarios"] input',
                )
                el?.focus()
              })
            }}
          >
            <option value="">Selecione</option>
            <option value="sim">Sim (mantém capítulo X)</option>
            <option value="nao">Não (remove capítulo X e renumerar)</option>
          </select>
        </FormField>
        {formData.tem_notificacao_orcamentaria === 'sim' ? (
          <FormField label="Data da notificação" error={err('data_notificacao_orcamentaria')} fieldKey="data_notificacao_orcamentaria">
            <CampoDataSd fieldKey="data_notificacao_orcamentaria" />
          </FormField>
        ) : null}
        <FormField
          label="Perfil de compreensão (Se Sim: 6.3 compreensão; Se Não: renumera 6.3→confirmação)"
          fieldKey="perfil_compreensao"
          help="Padrão V3: Não"
        >
          <select className={inputCls} style={optionStyle} value={formData.perfil_compreensao || 'nao'} onChange={onChange('perfil_compreensao')}>
            <option value="sim">Sim</option>
            <option value="nao">Não</option>
          </select>
        </FormField>
        <FormField
          label="Percentual honorários (pedido p) (opcional); padrão V3: 30%"
          error={err('percentual_honorarios')}
          fieldKey="percentual_honorarios"
          help="Digite só o número, ex.: 30"
        >
          <input
            className={inputCls}
            value={formData.percentual_honorarios || ''}
            onChange={onChange('percentual_honorarios')}
            onBlur={onBlurPercentual}
            placeholder="Em branco = 30% (padrão V3)"
          />
        </FormField>
      </FormSection>

      <FormSection title="Textos do advogado (obrigatórios)">
        <p className={labelMuted}>
          A IA não escreve nem altera estes campos. Se vazios, a geração é bloqueada.
          {sugestaoIaHabilitada ? null : ' Sugestão por IA desligada.'}
        </p>
        <FormField label="Entrevista integral" error={err('entrevista_integral')} fieldKey="entrevista_integral">
          <CampoTextoLongo
            className={`w-full ${inputCls}`}
            variante="longo"
            placeholder="Uma pergunta/resposta por parágrafo, na ordem original."
            value={formData.entrevista_integral || ''}
            onChange={onChange('entrevista_integral')}
            spellCheck
          />
        </FormField>
        <FormField
          label="Teses individualizadas"
          error={err('teses_individualizadas')}
          fieldKey="teses_individualizadas"
        >
          <CampoTextoLongo
            className={`w-full ${inputCls}`}
            variante="longo"
            value={formData.teses_individualizadas || ''}
            onChange={onChange('teses_individualizadas')}
            sugestao={sugestaoSd('teses_individualizadas') || undefined}
            estadoSugestao={lerEstadoSugestao(formData, 'teses_individualizadas')}
            onSugestaoEstadoChange={est => setEstadoSugestaoSd('teses_individualizadas', est)}
            onRestaurarSugestao={() => restaurarSd('teses_individualizadas')}
            spellCheck
          />
        </FormField>
        <FormField
          label="Síntese das respostas favoráveis"
          error={err('sintese_respostas_favoraveis')}
          fieldKey="sintese_respostas_favoraveis"
        >
          <CampoTextoLongo
            className={`w-full ${inputCls}`}
            variante="longo"
            value={formData.sintese_respostas_favoraveis || ''}
            onChange={onChange('sintese_respostas_favoraveis')}
            sugestao={sugestaoSd('sintese_respostas_favoraveis') || undefined}
            estadoSugestao={lerEstadoSugestao(formData, 'sintese_respostas_favoraveis')}
            onSugestaoEstadoChange={est =>
              setEstadoSugestaoSd('sintese_respostas_favoraveis', est)
            }
            onRestaurarSugestao={() => restaurarSd('sintese_respostas_favoraveis')}
            spellCheck
          />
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
          <CampoTextoLongo
            className={`w-full ${inputCls}`}
            variante="curto"
            value={formData.acesso_digital || ''}
            onChange={onChange('acesso_digital')}
            placeholder="Limitações de transporte e internet, quando conhecidos"
            spellCheck
          />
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
          <CampoTextoLongo
            className={`w-full ${inputCls}`}
            variante="curto"
            value={formData.sintese_indeferimentos || ''}
            onChange={onChange('sintese_indeferimentos')}
            placeholder="Ex.: o benefício foi indeferido"
            sugestao={sugestaoSd('sintese_indeferimentos') || undefined}
            estadoSugestao={lerEstadoSugestao(formData, 'sintese_indeferimentos')}
            onSugestaoEstadoChange={est =>
              setEstadoSugestaoSd('sintese_indeferimentos', est)
            }
            onRestaurarSugestao={() => restaurarSd('sintese_indeferimentos')}
            spellCheck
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
        <div className="flex flex-wrap gap-3 pb-1">
          <button
            type="button"
            className="text-xs font-medium underline"
            style={{ color: isLight ? '#6B7280' : '#9CA3AF' }}
            onClick={() => marcarTodasProvas('')}
          >
            Marcar tudo como: Inferir dos dados
          </button>
          <button
            type="button"
            className="text-xs font-medium underline"
            style={{ color: isLight ? '#6B7280' : '#9CA3AF' }}
            onClick={() => marcarTodasProvas('')}
          >
            Limpar
          </button>
        </div>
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
          <FormField
            key={key}
            label={label}
            className={
              resumoImportPdf?.campos?.includes(key) ||
              (formData[key] === 'sim' &&
                MAPA_DATA_PARA_PROVA_SD.some((m) => m.provaKey === key))
                ? 'ring-1 ring-amber-400/40 rounded-lg'
                : undefined
            }
          >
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
        <div className="pt-2 space-y-3">
          <CampoPosicaoFolhaRosto
            value={formData[CHAVE_FORM_POSICAO_FOLHA]}
            onChange={(posicao) =>
              setFormData((prev) => ({
                ...prev,
                [CHAVE_FORM_POSICAO_FOLHA]: posicao,
              }))
            }
          />
          {gerando ? (
            <StatusAnimado ativo etapas={ETAPAS_GERAR_PETICAO} variante="inline" />
          ) : (
            <button
              type="button"
              disabled={gerando}
              onClick={onGerar}
              className="rounded-md bg-amber-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              Gerar petição Seguro-Defeso
            </button>
          )}
        </div>
      ) : null}
    </div>
  )
}

