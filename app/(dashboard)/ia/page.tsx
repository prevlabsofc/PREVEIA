'use client'
import { useEffect, useState, useRef, useCallback, useMemo } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { motion } from 'framer-motion'
import { Send, Plus, Loader2, Sparkles, ArrowDown, FileText, Eye } from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { BackButton } from '@/components/BackButton'
import { PageContainer } from '@/components/layout/PageContainer'
import { HistoricoConversas, type PatchConversa } from '@/components/ia/HistoricoConversas'
import { AvisoCitacao } from '@/components/AvisoCitacao'
import { MarkdownMessage } from '@/components/MarkdownMessage'
import { PeticaoChecklist } from '@/components/ia/peticao/PeticaoChecklist'
import { PeticaoFormStepView, type PeticaoFormStepHandlers } from '@/components/ia/peticao/PeticaoFormStepView'
import { PetitionLivePreview } from '@/components/peticao/PetitionLivePreview'
import {
  type IaMessage,
  isFormStepMessage,
  messagesParaConsultora,
} from '@/lib/ia-message'
import {
  CHIP_GERAR_PETICAO,
  detectaIntencaoPeticao,
  labelDaSecao,
  proximaSecao,
  secaoDoCampo,
  secoesDoAgente,
  type PeticaoChatStepId,
  type PeticaoFormStepData,
} from '@/lib/agentes/peticao-chat-fluxo'
import type { DadosAdvogadoPeticao } from '@/lib/peticao-export'
import { isAgenteSalarioMaternidade, isAgenteSmRural } from '@/lib/agentes/catalogo'
import {
  extrairDadosPeticaoDeTexto,
  mesclarPrefill,
} from '@/lib/agentes/extrair-dados-peticao'
import {
  mapearClienteParaFormPeticao,
  validarClienteParaPeticao,
} from '@/lib/cliente-peticao'
import { formatarEnderecoAutorPeticao, formatarEnderecoQualificacao, mascaraCEP } from '@/lib/formatar-endereco'
import { buscarSubsecao } from '@/lib/jurisdicao/subsecoes'
import { trfPorUf } from '@/lib/jurisdicao/trf'
import {
  escolherOabParaPeticao,
  type LawyerOab,
} from '@/lib/lawyer-oabs'
import { flexionarAtividadeTimeline } from '@/lib/peticao-sm-rural'
import {
  formSmTemErros,
  validarFormularioSm,
  type ErrosFormSm,
} from '@/lib/validar-form-peticao'
import { normalizarEstiloPeticao, type EstiloPeticao } from '@/lib/peticao-export'
import { useEscapeKey } from '@/lib/use-escape-key'
import { IA_NOVA_CONVERSA_EVENT, shortcutNovaConversaIa, shortcutNovaConversaIaAlt } from '@/lib/dashboard-keyboard'

const supabase = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)

interface Conversa {
  id: string
  title: string
  messages: IaMessage[]
  updated_at: string
  pasta?: string | null
  client_id?: string | null
}
interface Cliente {
  id: string
  name: string
  cpf?: string | null
  [key: string]: unknown
}

const CHIPS = [
  CHIP_GERAR_PETICAO,
  'Qual a carência do BPC/LOAS?',
  'Como provar atividade rural?',
  'Documentos para aposentadoria rural?',
  'Valor do salário-maternidade 2026?',
  'Requisitos para auxílio-doença?',
]

function ultimoFluxoAtivo(msgs: IaMessage[]): PeticaoFormStepData | null {
  for (let i = msgs.length - 1; i >= 0; i--) {
    const m = msgs[i]
    if (isFormStepMessage(m) && m.formStep.status === 'active') return m.formStep
    if (isFormStepMessage(m) && m.formStep.step === 'resultado' && m.formStep.status === 'done') return null
  }
  return null
}

function collectDoneSteps(msgs: IaMessage[]): Set<string> {
  const done = new Set<string>()
  for (const m of msgs) {
    if (isFormStepMessage(m) && m.formStep.status === 'done') {
      if (m.formStep.step !== 'categoria' && m.formStep.step !== 'agente') {
        done.add(m.formStep.step)
      }
    }
  }
  return done
}

export default function IAPage() {
  const [conversas, setConversas] = useState<Conversa[]>([])
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [loadingConversas, setLoadingConversas] = useState(true)
  const [userId, setUserId] = useState<string | null>(null)
  const [isLight, setIsLight] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const messagesScrollRef = useRef<HTMLDivElement>(null)
  const [atBottom, setAtBottom] = useState(true)
  const abortRef = useRef<AbortController | null>(null)
  /** Evita race: saves antigos não sobrescrevem mensagens mais novas no estado local. */
  const saveGenRef = useRef<Record<string, number>>({})
  const activeIdRef = useRef<string | null>(null)

  const [petForm, setPetForm] = useState<Record<string, string>>({})
  const [petProvas, setPetProvas] = useState<string[]>([])
  const [petContexto, setPetContexto] = useState('')
  const [petObs, setPetObs] = useState('')
  const [petCor, setPetCor] = useState('#1d4ed8')
  const [petEstilo, setPetEstilo] = useState<EstiloPeticao>('moderno')
  const [petClientId, setPetClientId] = useState('')
  const [petErrors, setPetErrors] = useState<ErrosFormSm>({})
  const [imagensPreview, setImagensPreview] = useState<string[]>([])
  const [imagensNomes, setImagensNomes] = useState<string[]>([])
  const [cepLoading, setCepLoading] = useState(false)
  const [subsecaoManual, setSubsecaoManual] = useState(false)
  const [lawyerOabs, setLawyerOabs] = useState<LawyerOab[]>([])
  const [lawyerOabLegado, setLawyerOabLegado] = useState<{
    oab_number?: string
    oab_uf?: string
  }>({})
  const [petStreaming, setPetStreaming] = useState(false)
  const [agentMeta, setAgentMeta] = useState<{ key: string; nome: string; grupoId: number; grupoLabel: string } | null>(null)
  const [voltarAoResumo, setVoltarAoResumo] = useState(false)
  const [previewCollapsed, setPreviewCollapsed] = useState(false)
  const [previewDrawerOpen, setPreviewDrawerOpen] = useState(false)
  const [avisosResumo, setAvisosResumo] = useState<
    { campo: string; label: string; step: PeticaoChatStepId }[]
  >([])
  const [advPeticao, setAdvPeticao] = useState<DadosAdvogadoPeticao | null>(null)
  const [streamPreviewText, setStreamPreviewText] = useState('')

  const active = conversas.find(c => c.id === activeId)
  const messages = active?.messages || []
  useEffect(() => {
    activeIdRef.current = activeId
  }, [activeId])
  const fluxoAtivo = useMemo(() => ultimoFluxoAtivo(messages), [messages])
  const checklistItems = useMemo(
    () => secoesDoAgente(agentMeta?.key || fluxoAtivo?.agentKey),
    [agentMeta?.key, fluxoAtivo?.agentKey],
  )
  const doneSteps = useMemo(() => collectDoneSteps(messages), [messages])

  const showPeticaoSide =
    Boolean(fluxoAtivo) &&
    fluxoAtivo?.step !== 'categoria' &&
    fluxoAtivo?.step !== 'agente'

  const cancelarGeracao = useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
    setLoading(false)
    setPetStreaming(false)
  }, [])

  useEscapeKey(loading || petStreaming, cancelarGeracao)

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const el = messagesScrollRef.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior })
  }, [])

  useEffect(() => {
    setAtBottom(true)
    scrollToBottom('auto')
  }, [activeId, scrollToBottom])

  useEffect(() => {
    const el = messagesScrollRef.current
    if (!el) return
    const onScroll = () => {
      setAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 80)
    }
    onScroll()
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (atBottom) scrollToBottom()
  }, [messages, loading, petStreaming, atBottom, scrollToBottom])

  useEffect(() => {
    async function loadConversas() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      setUserId(user.id)
      const [{ data }, { data: cli }, { data: lawyer }, { data: oabsRaw }] = await Promise.all([
        supabase.from('ia_conversations').select('*').eq('lawyer_id', user.id).order('updated_at', { ascending: false }),
        supabase.from('clients').select('*').eq('lawyer_id', user.id).order('name'),
        supabase
          .from('lawyers')
          .select('name, cor_peticao, estilo_peticao, oab_number, oab_uf, logo_url, office_id')
          .eq('id', user.id)
          .maybeSingle(),
        supabase
          .from('lawyer_oabs')
          .select('*')
          .eq('lawyer_id', user.id)
          .order('is_principal', { ascending: false }),
      ])
      setConversas((data as Conversa[]) || [])
      setClientes((cli as Cliente[]) || [])
      const oabs = (oabsRaw || []) as LawyerOab[]
      setLawyerOabs(oabs)
      if (lawyer) {
        const lw = lawyer as {
          name?: string
          cor_peticao?: string
          estilo_peticao?: string
          oab_number?: string
          oab_uf?: string
          logo_url?: string | null
          office_id?: string | null
        }
        setPetCor(lw.cor_peticao || '#1d4ed8')
        setPetEstilo(normalizarEstiloPeticao(lw.estilo_peticao))
        setLawyerOabLegado({ oab_number: lw.oab_number, oab_uf: lw.oab_uf })
        let officeNome: string | null = null
        let officeLogo: string | null = null
        if (lw.office_id) {
          const { data: office } = await supabase
            .from('offices')
            .select('nome, logo_url')
            .eq('id', lw.office_id)
            .maybeSingle()
          officeNome = office?.nome || null
          officeLogo = office?.logo_url || null
        }
        setAdvPeticao({
          name: lw.name,
          office_name: officeNome,
          oab_number: lw.oab_number,
          oab_uf: lw.oab_uf,
          logo_url: officeLogo || lw.logo_url || null,
        })
        const oabIni = escolherOabParaPeticao(oabs, null, {
          oab_number: lw.oab_number,
          oab_uf: lw.oab_uf,
        })
        if (oabIni) {
          setPetForm((prev) => ({
            ...prev,
            oab_number: prev.oab_number || oabIni.numero,
            oab_uf: prev.oab_uf || oabIni.uf,
            ...(oabIni.id ? { oab_id: prev.oab_id || oabIni.id } : {}),
          }))
        }
      }
      setLoadingConversas(false)
    }
    loadConversas()
  }, [])

  useEffect(() => {
    if (!activeId) return
    const msgs = conversas.find(c => c.id === activeId)?.messages || []
    let last: PeticaoFormStepData | null = null
    for (let i = msgs.length - 1; i >= 0; i--) {
      if (isFormStepMessage(msgs[i])) {
        last = msgs[i].formStep!
        break
      }
    }
    if (!last) {
      setAgentMeta(null)
      return
    }
    if (last.formData) setPetForm(last.formData)
    if (last.provas) setPetProvas(last.provas)
    if (last.contexto != null) setPetContexto(last.contexto)
    if (last.observacoesCliente != null) setPetObs(last.observacoesCliente)
    if (last.corPeticao) setPetCor(last.corPeticao)
    if (last.estiloPeticao) setPetEstilo(last.estiloPeticao)
    if (last.selectedClientId != null) setPetClientId(last.selectedClientId)
    if (last.imagensNomes) setImagensNomes(last.imagensNomes)
    if (last.agentKey) {
      setAgentMeta({
        key: last.agentKey,
        nome: last.agentNome || last.agentKey,
        grupoId: last.grupoId || 0,
        grupoLabel: last.grupoLabel || '',
      })
    }
  }, [activeId]) // eslint-disable-line react-hooks/exhaustive-deps

  function resetPeticaoLocal() {
    setPetForm({})
    setPetProvas([])
    setPetContexto('')
    setPetObs('')
    setPetClientId('')
    setPetErrors({})
    setImagensPreview([])
    setImagensNomes([])
    setAgentMeta(null)
    setSubsecaoManual(false)
    setVoltarAoResumo(false)
    setAvisosResumo([])
    setStreamPreviewText('')
  }

  async function novaConversa() {
    if (!userId) return
    const { data } = await supabase.from('ia_conversations').insert({ lawyer_id: userId, title: 'Nova conversa', messages: [] }).select().single()
    if (data) {
      setConversas(prev => [data as Conversa, ...prev])
      setActiveId(data.id)
      resetPeticaoLocal()
    }
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  useEffect(() => {
    function onNovaPedida() {
      void novaConversa()
    }
    window.addEventListener(IA_NOVA_CONVERSA_EVENT, onNovaPedida)
    return () => window.removeEventListener(IA_NOVA_CONVERSA_EVENT, onNovaPedida)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handler estável o suficiente para atalho global
  }, [userId])

  useEffect(() => {
    if (!userId) return
    const params = new URLSearchParams(window.location.search)
    if (params.get('nova') !== '1') return
    window.history.replaceState(null, '', '/ia')
    void novaConversa()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId])

  async function apagarConversa(id: string) {
    await supabase.from('ia_conversations').delete().eq('id', id)
    setConversas(prev => prev.filter(c => c.id !== id))
    if (activeId === id) setActiveId(null)
  }

  async function atualizarConversa(id: string, patch: PatchConversa) {
    setConversas(prev => prev.map(c => c.id === id ? { ...c, ...patch } : c))
    await supabase.from('ia_conversations').update(patch).eq('id', id)
  }

  async function renomearPasta(antiga: string, nova: string) {
    if (!userId) return
    setConversas(prev => prev.map(c => c.pasta === antiga ? { ...c, pasta: nova } : c))
    await supabase.from('ia_conversations').update({ pasta: nova }).eq('lawyer_id', userId).eq('pasta', antiga)
  }

  async function gerarTitulo(convId: string, pergunta: string, resposta: string) {
    try {
      const res = await fetch('/api/gerar-titulo-conversa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pergunta, resposta }),
      })
      if (!res.ok) return
      const { titulo } = await res.json()
      if (!titulo) return
      setConversas(prev => prev.map(c => c.id === convId ? { ...c, title: titulo } : c))
      await supabase.from('ia_conversations').update({ title: titulo }).eq('id', convId)
    } catch { /* ignore */ }
  }

  async function salvarConversa(id: string, msgs: IaMessage[], titulo?: string) {
    const gen = (saveGenRef.current[id] || 0) + 1
    saveGenRef.current[id] = gen
    const updatedAt = new Date().toISOString()
    // Optimistic: aplica mensagens imediatamente; NÃO reaplica após o await
    // (evita race que apagava o avanço categoria→agente e voltava à tela inicial).
    setConversas(prev =>
      prev.map(c =>
        c.id === id
          ? ({
              ...c,
              messages: msgs,
              updated_at: updatedAt,
              ...(titulo ? { title: titulo } : {}),
            } as Conversa)
          : c,
      ),
    )
    const updates: Record<string, unknown> = { messages: msgs, updated_at: updatedAt }
    if (titulo) updates.title = titulo
    await supabase.from('ia_conversations').update(updates).eq('id', id)
    if (saveGenRef.current[id] !== gen) return
  }

  async function ensureConvId(): Promise<string | null> {
    if (activeIdRef.current) return activeIdRef.current
    if (activeId) return activeId
    if (!userId) return null
    const { data } = await supabase.from('ia_conversations').insert({ lawyer_id: userId, title: 'Nova conversa', messages: [] }).select().single()
    if (!data) return null
    setConversas(prev => [data as Conversa, ...prev])
    setActiveId(data.id)
    activeIdRef.current = data.id
    return data.id
  }

  function snapshotFormStep(partial: PeticaoFormStepData): PeticaoFormStepData {
    return {
      ...partial,
      formData: { ...petForm, ...(partial.formData || {}) },
      provas: partial.provas ?? petProvas,
      contexto: partial.contexto ?? petContexto,
      observacoesCliente: partial.observacoesCliente ?? petObs,
      corPeticao: partial.corPeticao ?? petCor,
      estiloPeticao: partial.estiloPeticao ?? petEstilo,
      selectedClientId: partial.selectedClientId ?? petClientId,
      imagensNomes: partial.imagensNomes ?? imagensNomes,
      agentKey: partial.agentKey ?? agentMeta?.key,
      agentNome: partial.agentNome ?? agentMeta?.nome,
      grupoId: partial.grupoId ?? agentMeta?.grupoId,
      grupoLabel: partial.grupoLabel ?? agentMeta?.grupoLabel,
    }
  }

  async function appendMessages(convId: string, next: IaMessage[], titulo?: string) {
    await salvarConversa(convId, next, titulo)
  }

  async function pushFormStep(convId: string, step: PeticaoFormStepData, userText?: string) {
    // Lê o estado atual via functional update e persiste a mesma snapshot
    // (evita fechar sobre `conversas` obsoleto / double-setState).
    let next: IaMessage[] = []
    let eraVazia = false
    setConversas(prev => {
      const cur = prev.find(c => c.id === convId)
      const base = cur?.messages || []
      eraVazia = base.length === 0
      const marked = base.map((m, idx, arr) => {
        if (idx === arr.length - 1 && isFormStepMessage(m) && m.formStep.status === 'active') {
          return {
            ...m,
            formStep: snapshotFormStep({ ...m.formStep, status: 'done' }),
          }
        }
        return m
      })
      next = [...marked]
      if (userText) next.push({ role: 'user', content: userText })
      const payload = snapshotFormStep({ ...step, status: 'active', kind: 'peticao_flow' })
      next.push({
        role: 'assistant',
        type: 'form_step',
        content: labelDaSecao(step.step, step.agentKey || agentMeta?.key),
        formStep: payload,
      })
      return prev.map(c => (c.id === convId ? { ...c, messages: next } : c))
    })
    const gen = (saveGenRef.current[convId] || 0) + 1
    saveGenRef.current[convId] = gen
    const updatedAt = new Date().toISOString()
    const titulo = userText && eraVazia ? userText.slice(0, 40) : undefined
    const updates: Record<string, unknown> = { messages: next, updated_at: updatedAt }
    if (titulo) updates.title = titulo
    await supabase.from('ia_conversations').update(updates).eq('id', convId)
    if (saveGenRef.current[convId] !== gen) return
  }

  async function iniciarFluxoPeticao(textoUsuario?: string) {
    const convId = await ensureConvId()
    if (!convId) return
    resetPeticaoLocal()
    const prefill = textoUsuario ? extrairDadosPeticaoDeTexto(textoUsuario) : {}
    if (Object.keys(prefill).length) setPetForm(prefill)

    const base = conversas.find(c => c.id === convId)?.messages || messages
    const next: IaMessage[] = [...base]
    if (textoUsuario) next.push({ role: 'user', content: textoUsuario })
    next.push({
      role: 'assistant',
      type: 'form_step',
      content: 'Escolha a categoria da petição',
      formStep: {
        kind: 'peticao_flow',
        step: 'categoria',
        status: 'active',
        formData: prefill,
        prefillFromText: Object.keys(prefill).length ? prefill : undefined,
      },
    })
    const titulo = base.length === 0 ? (textoUsuario || 'Gerar petição').slice(0, 40) : undefined
    await appendMessages(convId, next, titulo)
  }

  function atualizarEndereco(patch: Record<string, string>) {
    setPetForm(p => {
      const next = { ...p, ...patch }
      const mun = (next.autor_municipio || '').trim()
      const uf = (next.autor_uf || '').trim().toUpperCase()
      if ('autor_municipio' in patch || 'autor_uf' in patch) {
        const subMap = buscarSubsecao(mun, uf)
        const trfAuto = trfPorUf(uf)
        if (trfAuto) next.trf = trfAuto
        if (subMap) {
          next.subsecao_judiciaria = subMap
          setSubsecaoManual(false)
        } else if (mun && uf) {
          next.subsecao_judiciaria = next.subsecao_judiciaria || ''
          setSubsecaoManual(true)
        }
        const oabAuto = escolherOabParaPeticao(lawyerOabs, uf, lawyerOabLegado)
        if (oabAuto) {
          next.oab_number = oabAuto.numero
          next.oab_uf = oabAuto.uf
          if (oabAuto.id) next.oab_id = oabAuto.id
        }
      }
      next.endereco = formatarEnderecoAutorPeticao(next)
      return next
    })
  }

  async function buscarCep(cepRaw: string) {
    const n = cepRaw.replace(/\D/g, '')
    if (n.length !== 8) return
    setCepLoading(true)
    try {
      const res = await fetch(`https://viacep.com.br/ws/${n}/json/`)
      const data = await res.json()
      if (!data.erro) {
        atualizarEndereco({
          autor_logradouro: data.logradouro || '',
          autor_bairro: data.bairro || '',
          autor_municipio: data.localidade || '',
          autor_uf: data.uf || '',
          autor_cep: mascaraCEP(n),
        })
      }
    } catch { /* ignore */ }
    setCepLoading(false)
  }

  function selecionarCliente(clienteId: string) {
    setPetClientId(clienteId)
    if (!clienteId) return
    const cli = clientes.find(c => c.id === clienteId)
    if (!cli) return
    const validacao = validarClienteParaPeticao(cli)
    if (!validacao.ok) {
      alert(validacao.mensagem || 'Cliente incompleto')
      return
    }
    const mapped = mapearClienteParaFormPeticao(cli, {
      flexionarAtividade: flexionarAtividadeTimeline,
      buscarSubsecao,
      formatarEndereco: formatarEnderecoAutorPeticao,
      formatarEnderecoQualificacao: c => formatarEnderecoQualificacao(c as never),
    })
    const uf = String(cli.state || '').trim().toUpperCase()
    const oabAuto = escolherOabParaPeticao(lawyerOabs, uf, lawyerOabLegado)
    setSubsecaoManual(!mapped.subsecao)
    setPetForm(prev => ({
      ...prev,
      ...mapped.formPatch,
      ...(oabAuto
        ? {
            oab_number: oabAuto.numero,
            oab_uf: oabAuto.uf,
            ...(oabAuto.id ? { oab_id: oabAuto.id } : {}),
          }
        : {}),
    }))
    if (mapped.contextoExtra) {
      setPetContexto(prev => prev || mapped.contextoExtra)
    }
  }

  const LABELS_CAMPO_PETICAO: Record<string, string> = {
    nome: 'Nome completo',
    cpf: 'CPF',
    data_nascimento: 'Data de nascimento',
    estado_civil: 'Estado civil',
    profissao: 'Profissão',
    sexo_parte_autora: 'Sexo',
    autor_logradouro: 'Logradouro',
    autor_municipio: 'Município',
    autor_uf: 'UF',
    subsecao_judiciaria: 'Subseção judiciária',
    periodo_segurado: 'Período de atividade rural',
    nome_crianca: 'Nome da criança',
    data_nascimento_crianca: 'Nascimento da criança',
    data_requerimento: 'Data do requerimento',
    data_indeferimento: 'Data do indeferimento',
    nb: 'NB',
  }

  function rolarEDestacarErro(erros: ErrosFormSm, toastMsg?: string) {
    setPetErrors(erros)
    const primeiro = Object.keys(erros).find(k => erros[k as keyof ErrosFormSm])
    if (primeiro) {
      requestAnimationFrame(() => {
        const el =
          document.querySelector(`[data-field="${primeiro}"]`) ||
          document.querySelector('.peticao-form-error')
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        const input = el?.querySelector('input, select, textarea') as HTMLElement | null
        input?.focus?.()
      })
    }
    if (toastMsg) {
      const existing = document.getElementById('marple-toast-validacao')
      existing?.remove()
      const toast = document.createElement('div')
      toast.id = 'marple-toast-validacao'
      toast.textContent = toastMsg
      Object.assign(toast.style, {
        position: 'fixed',
        bottom: '24px',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: '9999',
        background: 'rgba(20,18,12,0.96)',
        color: '#F5F3EA',
        border: '1px solid rgba(239,68,68,0.55)',
        borderRadius: '12px',
        padding: '10px 16px',
        fontSize: '13px',
        fontWeight: '600',
        boxShadow: '0 8px 28px rgba(0,0,0,0.35)',
        maxWidth: '90vw',
      })
      document.body.appendChild(toast)
      window.setTimeout(() => toast.remove(), 4500)
    }
  }

  function montarAvisosResumo(erros: ErrosFormSm, agentKey: string) {
    return Object.keys(erros)
      .filter(k => erros[k as keyof ErrosFormSm])
      .map(campo => ({
        campo,
        label: LABELS_CAMPO_PETICAO[campo] || campo,
        step: secaoDoCampo(campo, agentKey),
      }))
  }

  function validarSecaoAtual(step: PeticaoChatStepId): boolean {
    if (!agentMeta) return true
    if (step === 'cliente' || step === 'mae' || step === 'dados_gerais') {
      if (!(petForm.nome || '').trim()) {
        rolarEDestacarErro({ nome: 'Informe o nome completo' }, 'Preencha: Nome completo')
        return false
      }
    }
    if (isAgenteSalarioMaternidade(agentMeta.key) && step === 'resumo') {
      const erros = validarFormularioSm(petForm, { rural: isAgenteSmRural(agentMeta.key) })
      if (formSmTemErros(erros)) {
        const avisos = montarAvisosResumo(erros, agentMeta.key)
        setAvisosResumo(avisos)
        setPetErrors(erros)
        const primeiro = avisos[0]
        if (primeiro) {
          rolarEDestacarErro(erros, `Preencha: ${primeiro.label}`)
        }
        return false
      }
      setAvisosResumo([])
    }
    if (step === 'filho' && isAgenteSalarioMaternidade(agentMeta.key)) {
      if (!(petForm.nome_crianca || '').trim()) {
        rolarEDestacarErro({ nome_crianca: 'Informe o nome da criança' }, 'Preencha: Nome da criança')
        return false
      }
    }
    setPetErrors({})
    return true
  }

  async function abrirEtapaParaEdicao(step: PeticaoChatStepId, fieldKey?: string) {
    const convId = activeIdRef.current || activeId
    if (!convId || !agentMeta?.key) return
    setVoltarAoResumo(true)
    setAvisosResumo([])
    await pushFormStep(convId, {
      kind: 'peticao_flow',
      step,
      status: 'active',
      agentKey: agentMeta.key,
      agentNome: agentMeta.nome,
      grupoId: agentMeta.grupoId,
      grupoLabel: agentMeta.grupoLabel,
    }, `Editar: ${labelDaSecao(step, agentMeta.key)}`)
    if (fieldKey) {
      window.setTimeout(() => {
        const el = document.querySelector(`[data-field="${fieldKey}"]`)
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        const input = el?.querySelector('input, select, textarea') as HTMLElement | null
        input?.focus?.()
      }, 120)
    }
  }

  async function gerarPeticaoNoChat() {
    const convId = activeId
    if (!convId || !agentMeta?.key) return
    if (!validarSecaoAtual('resumo')) return

    const nomeManual = (petForm.nome || '').trim()
    if (!petClientId && !nomeManual) {
      rolarEDestacarErro({ nome: 'Informe o nome completo' }, 'Preencha: Nome completo')
      return
    }

    await pushFormStep(convId, {
      kind: 'peticao_flow',
      step: 'resultado',
      status: 'active',
      agentKey: agentMeta.key,
      agentNome: agentMeta.nome,
      resultText: '',
    }, 'Gerar petição')

    setPetStreaming(true)
    setLoading(true)
    const controller = new AbortController()
    abortRef.current = controller

    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token
      if (!token) throw new Error('Sessão expirada')

      const res = await fetch('/api/gerar-documento', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          agentType: agentMeta.key,
          formData: {
            ...petForm,
            provas: petProvas,
            contexto:
              petContexto +
              (imagensPreview.length > 0
                ? `\n\n[${imagensPreview.length} imagem(ns) de prova anexada(s) pelo advogado]`
                : ''),
          },
          clientId: petClientId || null,
          clientName: nomeManual || null,
          observacoes: petObs.trim() || null,
        }),
      })

      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || 'Erro ao gerar petição')
      }

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let acc = ''
      let buffer = ''
      let documentId: string | null = null

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''

        for (const line of lines) {
          const trimmed = line.trim()
          if (!trimmed) continue
          let msg: { type?: string; text?: string; documentId?: string | null; message?: string }
          try {
            msg = JSON.parse(trimmed)
          } catch {
            acc += trimmed
            continue
          }
          if (msg.type === 'token' && typeof msg.text === 'string') {
            acc += msg.text
          } else if (msg.type === 'done' && msg.documentId) {
            documentId = msg.documentId
          } else if (msg.type === 'error') {
            throw new Error(msg.message || 'Erro na geração')
          }
        }

        const idMatch = acc.match(/\[DOCUMENT_ID\]\s*([a-f0-9-]+)/i)
        if (idMatch) documentId = idMatch[1]

        setStreamPreviewText(acc)
        setConversas(prev => prev.map(c => {
          if (c.id !== convId) return c
          const msgs = [...c.messages]
          const last = msgs[msgs.length - 1]
          if (isFormStepMessage(last)) {
            msgs[msgs.length - 1] = {
              ...last,
              formStep: {
                ...last.formStep,
                resultText: acc,
                documentId,
              },
            }
          }
          return { ...c, messages: msgs }
        }))
      }

      if (acc.includes('[ERRO_GERACAO]') || controller.signal.aborted) {
        const msg = controller.signal.aborted
          ? 'Geração cancelada.'
          : acc.match(/\[ERRO_GERACAO\]\s*(.+)/)?.[1]?.trim() || 'Erro na geração'
        setConversas(prev => {
          return prev.map(c => {
            if (c.id !== convId) return c
            const msgs = [...c.messages]
            const last = msgs[msgs.length - 1]
            if (isFormStepMessage(last)) {
              msgs[msgs.length - 1] = {
                ...last,
                formStep: {
                  ...last.formStep,
                  status: 'done',
                  error: msg,
                  resultText: acc,
                },
              }
            }
            void salvarConversa(convId, msgs)
            return { ...c, messages: msgs }
          })
        })
        return
      }

      setConversas(prev => {
        return prev.map(c => {
          if (c.id !== convId) return c
          const msgs = [...c.messages]
          const last = msgs[msgs.length - 1]
          if (isFormStepMessage(last)) {
            msgs[msgs.length - 1] = {
              ...last,
              content: 'Petição gerada',
              formStep: {
                ...snapshotFormStep(last.formStep),
                step: 'resultado',
                status: 'done',
                resultText: acc,
                documentId,
              },
            }
          }
          void salvarConversa(convId, msgs, 'Petição gerada')
          return { ...c, messages: msgs }
        })
      })
    } catch (e: unknown) {
      if ((e as { name?: string })?.name === 'AbortError') {
        setConversas(prev => prev.map(c => {
          if (c.id !== convId) return c
          const msgs = [...c.messages]
          const last = msgs[msgs.length - 1]
          if (isFormStepMessage(last)) {
            msgs[msgs.length - 1] = {
              ...last,
              formStep: { ...last.formStep, status: 'done', error: 'Geração cancelada (ESC).' },
            }
          }
          void salvarConversa(convId, msgs)
          return { ...c, messages: msgs }
        }))
      } else {
        const msg = e instanceof Error ? e.message : 'Erro ao gerar'
        alert(msg)
      }
    } finally {
      setPetStreaming(false)
      setLoading(false)
      abortRef.current = null
    }
  }

  const handlers: PeticaoFormStepHandlers = {
    onEscolherCategoria: async (grupo) => {
      // Sempre a conversa atual — nunca criar outra no meio do fluxo.
      const convId = activeIdRef.current || activeId
      if (!convId) return
      setAgentMeta(prev => prev ? { ...prev, grupoId: grupo.id, grupoLabel: grupo.label } : {
        key: '', nome: '', grupoId: grupo.id, grupoLabel: grupo.label,
      })
      await pushFormStep(convId, {
        kind: 'peticao_flow',
        step: 'agente',
        status: 'active',
        grupoId: grupo.id,
        grupoLabel: grupo.label,
      }, `Categoria: ${grupo.label}`)
    },
    onEscolherAgente: async (agente, grupo) => {
      const convId = activeIdRef.current || activeId
      if (!convId) return
      setAgentMeta({
        key: agente.key,
        nome: agente.nome,
        grupoId: grupo.id,
        grupoLabel: grupo.label,
      })
      const primeira = secoesDoAgente(agente.key)[0]?.id || 'cliente'
      await pushFormStep(convId, {
        kind: 'peticao_flow',
        step: primeira,
        status: 'active',
        agentKey: agente.key,
        agentNome: agente.nome,
        grupoId: grupo.id,
        grupoLabel: grupo.label,
      }, `Agente: ${agente.nome}`)
    },
    onContinuarSecao: async () => {
      const convId = activeIdRef.current || activeId
      if (!convId || !fluxoAtivo || !agentMeta?.key) return
      if (!validarSecaoAtual(fluxoAtivo.step)) return
      const next = voltarAoResumo ? 'resumo' as PeticaoChatStepId : proximaSecao(agentMeta.key, fluxoAtivo.step)
      setVoltarAoResumo(false)
      if (!next) return
      await pushFormStep(convId, {
        kind: 'peticao_flow',
        step: next,
        status: 'active',
        agentKey: agentMeta.key,
        agentNome: agentMeta.nome,
        grupoId: agentMeta.grupoId,
        grupoLabel: agentMeta.grupoLabel,
      })
    },
    onEditarSecao: async (step) => {
      await abrirEtapaParaEdicao(step)
    },
    onPreencherCampo: async (step, fieldKey) => {
      await abrirEtapaParaEdicao(step, fieldKey)
    },
    avisosResumo,
    onGerar: () => { void gerarPeticaoNoChat() },
    onCancelarFluxo: () => {
      cancelarGeracao()
      resetPeticaoLocal()
    },
    onChangeForm: (patch) => setPetForm(p => ({ ...p, ...patch })),
    onSelecionarCliente: selecionarCliente,
    onToggleProva: (texto) => {
      setPetProvas(prev => prev.includes(texto) ? prev.filter(x => x !== texto) : [...prev, texto])
    },
    onSetProvas: setPetProvas,
    onContexto: setPetContexto,
    onObservacoes: setPetObs,
    onCor: setPetCor,
    onEstilo: setPetEstilo,
    onImagens: (files) => {
      const list = Array.from(files)
      if (!list.length) return
      setImagensNomes(prev => [...prev, ...list.map(f => f.name)])
      list.forEach(f => {
        const reader = new FileReader()
        reader.onload = ev => setImagensPreview(prev => [...prev, ev.target?.result as string])
        reader.readAsDataURL(f)
      })
    },
    onRemoverImagem: (i) => {
      setImagensPreview(prev => prev.filter((_, idx) => idx !== i))
      setImagensNomes(prev => prev.filter((_, idx) => idx !== i))
    },
    buscarCep,
    atualizarEndereco,
    setSubsecaoManual,
  }

  async function enviar(texto?: string) {
    const msg = (texto || input).trim()
    if (!msg || loading || petStreaming) return

    if (detectaIntencaoPeticao(msg) || msg === CHIP_GERAR_PETICAO) {
      setInput('')
      await iniciarFluxoPeticao(msg === CHIP_GERAR_PETICAO ? CHIP_GERAR_PETICAO : msg)
      return
    }

    if (fluxoAtivo && fluxoAtivo.step !== 'resultado' && fluxoAtivo.step !== 'categoria' && fluxoAtivo.step !== 'agente') {
      const extracted = extrairDadosPeticaoDeTexto(msg)
      if (Object.keys(extracted).length) {
        setPetForm(prev => mesclarPrefill(prev, extracted, true))
        const convId = activeId || (await ensureConvId())
        if (!convId) return
        const withUser: IaMessage[] = [...messages, { role: 'user', content: msg }]
        const patchedMsgs: IaMessage[] = withUser.map(m => {
          if (isFormStepMessage(m) && m.formStep.status === 'active') {
            return {
              ...m,
              formStep: {
                ...m.formStep,
                formData: mesclarPrefill(petForm, extracted, true),
                prefillFromText: extracted,
              },
            }
          }
          return m
        })
        // form_step ativo pode estar antes da nova msg do user
        for (let i = patchedMsgs.length - 2; i >= 0; i--) {
          const m = patchedMsgs[i]
          if (isFormStepMessage(m) && m.formStep.status === 'active') {
            patchedMsgs[i] = {
              ...m,
              formStep: {
                ...m.formStep,
                formData: mesclarPrefill(petForm, extracted, true),
                prefillFromText: extracted,
              },
            }
            break
          }
        }
        setInput('')
        await appendMessages(convId, patchedMsgs)
        return
      }
    }

    let convId = activeId
    if (!convId) {
      if (!userId) return
      const { data } = await supabase.from('ia_conversations').insert({ lawyer_id: userId, title: 'Nova conversa', messages: [] }).select().single()
      if (!data) return
      setConversas(prev => [data as Conversa, ...prev])
      setActiveId(data.id)
      convId = data.id
    }
    if (!convId) return

    const userMsg: IaMessage = { role: 'user', content: msg }
    const currentMsgs = [...messages, userMsg]

    setConversas(prev => prev.map(c => c.id === convId ? { ...c, messages: currentMsgs } : c))
    setInput('')
    setLoading(true)

    const primeiraTroca = messages.length === 0
    const titulo = primeiraTroca ? msg.slice(0, 40) : undefined
    const controller = new AbortController()
    abortRef.current = controller

    try {
      const res = await fetch('/api/ia-consultora', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ messages: messagesParaConsultora(currentMsgs) }),
      })

      if (!res.ok || !res.body) throw new Error('Erro na resposta')

      const assistantMsg: IaMessage = { role: 'assistant', content: '' }
      const withAssistant = [...currentMsgs, assistantMsg]
      setConversas(prev => prev.map(c => c.id === convId ? { ...c, messages: withAssistant } : c))

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let acc = ''
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        acc += decoder.decode(value)
        setConversas(prev => prev.map(c => {
          if (c.id !== convId) return c
          const msgs = [...c.messages]
          msgs[msgs.length - 1] = { role: 'assistant', content: acc }
          return { ...c, messages: msgs }
        }))
      }

      const finalMsgs: IaMessage[] = [...currentMsgs, { role: 'assistant', content: acc }]
      await salvarConversa(convId, finalMsgs, titulo)
      if (primeiraTroca && acc.trim()) void gerarTitulo(convId, msg, acc)
    } catch (e: unknown) {
      if ((e as { name?: string })?.name === 'AbortError') {
        const errMsgs: IaMessage[] = [...currentMsgs, { role: 'assistant', content: '_Geração cancelada (ESC)._' }]
        setConversas(prev => prev.map(c => c.id === convId ? { ...c, messages: errMsgs } : c))
        await salvarConversa(convId, errMsgs, titulo)
      } else {
        const errMsgs: IaMessage[] = [...currentMsgs, { role: 'assistant', content: 'Desculpe, ocorreu um erro. Tente novamente.' }]
        setConversas(prev => prev.map(c => c.id === convId ? { ...c, messages: errMsgs } : c))
        await salvarConversa(convId, errMsgs, titulo)
      }
    } finally {
      setLoading(false)
      abortRef.current = null
    }
  }

  const isEmptyState = !activeId || messages.length === 0
  const showChecklist = Boolean(
    fluxoAtivo &&
    agentMeta?.key &&
    fluxoAtivo.step !== 'categoria' &&
    fluxoAtivo.step !== 'agente' &&
    checklistItems.length > 0,
  )

  return (
    <PageContainer
      variant="app"
      hideBack
      contentClassName="flex flex-row gap-4 min-h-0"
    >
      {/* ESQUERDA ~300px — voltar + nova conversa + histórico */}
      <div className="w-[300px] flex-shrink-0 flex flex-col min-h-0">
        <div className="flex items-center gap-2 mb-2 flex-shrink-0">
          <BackButton iconOnly />
          <button
            type="button"
            onClick={() => void novaConversa()}
            title={`Nova conversa · ${shortcutNovaConversaIa()} · ${shortcutNovaConversaIaAlt()}`}
            className="btn-gold flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm"
          >
            <Plus size={16} /> Nova conversa
          </button>
        </div>
        <GlassCard
          intensity={0.2}
          style={{ padding: 0, flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
          contentClassName="flex flex-1 flex-col min-h-0 p-3 overflow-y-auto"
        >
          <HistoricoConversas
            conversas={conversas}
            clientes={clientes}
            activeId={activeId}
            loading={loadingConversas}
            isLight={isLight}
            onSelecionar={setActiveId}
            onExcluir={apagarConversa}
            onAtualizar={atualizarConversa}
            onRenomearPasta={renomearPasta}
          />
        </GlassCard>
      </div>

      {/* CENTRO — conversa em toda a largura restante */}
      <div className="flex-1 flex flex-col min-h-0 min-w-0">
        <GlassCard
          intensity={0.2}
          style={{ padding: 0, flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
          contentClassName="relative flex flex-1 flex-col min-h-0"
        >
          <div ref={messagesScrollRef} className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-6">
            {isEmptyState ? (
              <div className="h-full w-full flex flex-col items-center justify-center text-center px-4">
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4"
                  style={{ background: 'rgba(212,175,55,0.12)', border: '1px solid rgba(212,175,55,0.25)' }}
                >
                  <Sparkles size={30} color="#D4AF37" />
                </motion.div>
                <h2 className="text-xl font-bold mb-2" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
                  IA Consultora Jurídica
                </h2>
                <p className="text-sm text-gray-400 mb-2 max-w-md">
                  Tire dúvidas sobre benefícios, carências, jurisprudência — ou gere uma petição com os mesmos agentes de /agentes.
                </p>
                <p className="text-xs font-medium mb-6" style={{ color: '#D4AF37' }}>
                  ↓ Digite sua pergunta abaixo ou clique em um exemplo
                </p>
                <div className="w-full max-w-xl">
                  <p className="text-[10px] font-bold tracking-widest mb-3" style={{ color: '#666' }}>
                    ATALHOS — CLIQUE PARA ENVIAR
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {CHIPS.map(chip => (
                      <button
                        key={chip}
                        onClick={() => enviar(chip)}
                        disabled={loading}
                        className="flex items-start gap-2 text-xs p-3 rounded-xl text-left transition-all duration-200 hover:bg-[rgba(212,175,55,0.08)] hover:border-[rgba(212,175,55,0.4)] hover:text-[#ddd] disabled:opacity-50"
                        style={
                          chip === CHIP_GERAR_PETICAO
                            ? {
                                background: 'var(--form-btn-primary-bg, #D9A21B)',
                                border: '1px solid rgba(217,162,27,0.6)',
                                color: 'var(--form-btn-primary-text, #18213A)',
                                fontWeight: 700,
                                boxShadow: '0 4px 16px rgba(217,162,27,0.3)',
                              }
                            : {
                                background: 'rgba(255,255,255,0.03)',
                                border: '1px solid rgba(212,175,55,0.18)',
                                color: '#aaa',
                              }
                        }
                      >
                        {chip === CHIP_GERAR_PETICAO
                          ? <FileText size={12} className="flex-shrink-0 mt-0.5" style={{ color: 'inherit' }} />
                          : <Sparkles size={12} color="#D4AF37" className="flex-shrink-0 mt-0.5" />}
                        <span>{chip}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="w-full min-w-0 space-y-4">
                {messages.map((msg, i) => (
                  <div
                    key={i}
                    id={`msg-${i}`}
                    className={`flex scroll-mt-6 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    {isFormStepMessage(msg) ? (
                      <PeticaoFormStepView
                        data={msg.formStep}
                        isLight={isLight}
                        clientes={clientes}
                        formErrors={petErrors}
                        imagensPreview={imagensPreview}
                        cepLoading={cepLoading}
                        subsecaoManual={subsecaoManual}
                        streaming={petStreaming && i === messages.length - 1}
                        handlers={handlers}
                        liveForm={petForm}
                        liveProvas={petProvas}
                        liveContexto={petContexto}
                        liveObs={petObs}
                        liveCor={petCor}
                        liveEstilo={petEstilo}
                        liveClientId={petClientId}
                        oabs={lawyerOabs}
                      />
                    ) : (
                      <div
                        className={`max-w-[80%] p-4 rounded-2xl text-sm leading-relaxed ${msg.role === 'user' ? 'whitespace-pre-wrap' : ''}`}
                        style={{
                          background:
                            msg.role === 'user'
                              ? 'linear-gradient(135deg, rgba(212,175,55,0.2), rgba(212,175,55,0.08))'
                              : isLight
                                ? 'rgba(0,0,0,0.04)'
                                : 'rgba(255,255,255,0.03)',
                          border:
                            msg.role === 'user'
                              ? '1px solid rgba(212,175,55,0.25)'
                              : `1px solid ${isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.07)'}`,
                          color: isLight ? '#1E1E1E' : '#ddd',
                        }}
                      >
                        {msg.role === 'assistant' && msg.content ? (
                          <MarkdownMessage
                            content={msg.content}
                            isLight={isLight}
                            streaming={loading && i === messages.length - 1}
                            fontes
                          />
                        ) : (
                          msg.content ||
                          (loading && i === messages.length - 1 && (
                            <Loader2 size={16} className="animate-spin" />
                          ))
                        )}
                        {msg.role === 'assistant' && msg.content && (
                          <AvisoCitacao text={msg.content} isLight={isLight} className="mt-3" />
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {!isEmptyState && !atBottom && (
            <button
              type="button"
              onClick={() => scrollToBottom()}
              aria-label="Ir para a mensagem mais recente"
              className="absolute bottom-24 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-medium transition-all duration-200 hover:bg-[rgba(212,175,55,0.18)]"
              style={{
                background: isLight ? 'rgba(255,255,255,0.95)' : 'rgba(20,18,12,0.92)',
                border: '1px solid rgba(212,175,55,0.35)',
                color: '#D4AF37',
                boxShadow: '0 6px 20px rgba(0,0,0,0.35)',
              }}
            >
              <ArrowDown size={11} /> Mensagens recentes
            </button>
          )}

          <div
            className="p-4 flex-shrink-0"
            style={{ borderTop: `1px solid ${isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.06)'}` }}
          >
            {!isEmptyState && (
              <div className="flex gap-2 mb-2 overflow-x-auto items-center">
                <button
                  type="button"
                  onClick={() => enviar(CHIP_GERAR_PETICAO)}
                  disabled={loading || petStreaming}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-full text-[11px] font-bold whitespace-nowrap"
                  style={{
                    background: 'var(--form-btn-primary-bg, #D9A21B)',
                    border: '1px solid rgba(217,162,27,0.55)',
                    color: 'var(--form-btn-primary-text, #18213A)',
                    boxShadow: '0 2px 12px rgba(217,162,27,0.35)',
                  }}
                >
                  <FileText size={12} /> {CHIP_GERAR_PETICAO}
                </button>
                {showPeticaoSide && (
                  <button
                    type="button"
                    className="lg:hidden flex items-center gap-1.5 px-3 py-2 rounded-full text-[10px] font-bold"
                    style={{
                      background: isLight ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.05)',
                      border: '1px solid rgba(212,175,55,0.3)',
                      color: '#D4AF37',
                    }}
                    onClick={() => setPreviewDrawerOpen(true)}
                  >
                    <Eye size={11} /> Ver prévia
                  </button>
                )}
              </div>
            )}
            <div
              className="flex items-center gap-2 w-full rounded-2xl p-1 transition-all duration-300"
              style={
                isEmptyState
                  ? {
                      boxShadow: '0 0 0 2px rgba(212,175,55,0.35), 0 0 24px rgba(212,175,55,0.15)',
                      animation: 'glow-pulse 2.5s ease-in-out infinite',
                    }
                  : undefined
              }
            >
              <input
                ref={inputRef}
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') enviar()
                }}
                placeholder={
                  fluxoAtivo
                    ? 'Envie dados em texto livre (ex.: cliente Maria, CPF…) ou continue nas caixinhas'
                    : 'Digite sua pergunta ou “Gerar petição”…'
                }
                className="input-glass flex-1 px-4 text-sm"
                style={{
                  height: 48,
                  ...(isEmptyState ? { borderColor: 'rgba(212,175,55,0.35)' } : {}),
                }}
                spellCheck={true}
              />
              <motion.button
                onClick={() => enviar()}
                disabled={loading || petStreaming || !input.trim()}
                className="btn-gold w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0"
                animate={isEmptyState && input.trim() ? { scale: [1, 1.06, 1] } : { scale: 1 }}
                transition={{ duration: 1.5, repeat: isEmptyState && input.trim() ? Infinity : 0 }}
              >
                {loading || petStreaming ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
              </motion.button>
            </div>
            {(loading || petStreaming) && (
              <p className="text-center text-[10px] mt-2" style={{ color: '#888' }}>
                Pressione{' '}
                <kbd
                  className="px-1.5 py-0.5 rounded text-[9px]"
                  style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)' }}
                >
                  Esc
                </kbd>{' '}
                para cancelar
              </p>
            )}
            {isEmptyState && !loading && (
              <p className="text-center text-[10px] mt-2" style={{ color: '#666' }}>
                Pressione{' '}
                <kbd
                  className="px-1.5 py-0.5 rounded text-[9px]"
                  style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)' }}
                >
                  Enter
                </kbd>{' '}
                para enviar
              </p>
            )}
          </div>
        </GlassCard>
      </div>

      {/* DIREITA ~360px — progresso + prévia (só no fluxo de petição) */}
      {showPeticaoSide && (
        <aside
          className={`hidden lg:flex flex-col gap-3 min-h-0 flex-shrink-0 ${
            previewCollapsed ? 'w-10' : 'w-[360px]'
          }`}
          aria-label="Progresso e prévia da petição"
        >
          {!previewCollapsed && showChecklist && (
            <PeticaoChecklist
              items={checklistItems}
              current={fluxoAtivo?.step || null}
              doneIds={doneSteps}
              isLight={isLight}
              variant="vertical"
            />
          )}
          <div className="flex-1 min-h-0 overflow-hidden">
            <PetitionLivePreview
              formData={petForm}
              adv={advPeticao}
              streamingText={streamPreviewText || fluxoAtivo?.resultText || ''}
              streaming={petStreaming}
              isLight={isLight}
              estilo={petEstilo}
              corPeticao={petCor}
              agentType={agentMeta?.key || fluxoAtivo?.agentKey || null}
              collapsed={previewCollapsed}
              onToggleCollapse={() => setPreviewCollapsed(v => !v)}
              compact
              className="h-full"
            />
          </div>
        </aside>
      )}

      {previewDrawerOpen && showPeticaoSide && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex flex-col justify-end"
          style={{ background: 'rgba(0,0,0,0.55)' }}
          onClick={() => setPreviewDrawerOpen(false)}
        >
          <div
            className="rounded-t-2xl p-4 max-h-[85vh] overflow-y-auto"
            style={{
              background: isLight ? '#F8F8F8' : '#0A0A0A',
              borderTop: '1px solid rgba(212,175,55,0.25)',
            }}
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-[10px] font-bold tracking-widest" style={{ color: '#D4AF37' }}>
                PRÉVIA DA PETIÇÃO
              </span>
              <button
                type="button"
                className="text-xs"
                style={{ color: '#888' }}
                onClick={() => setPreviewDrawerOpen(false)}
              >
                Fechar
              </button>
            </div>
            {showChecklist && (
              <PeticaoChecklist
                items={checklistItems}
                current={fluxoAtivo?.step || null}
                doneIds={doneSteps}
                isLight={isLight}
                variant="vertical"
              />
            )}
            <PetitionLivePreview
              formData={petForm}
              adv={advPeticao}
              streamingText={streamPreviewText || fluxoAtivo?.resultText || ''}
              streaming={petStreaming}
              isLight={isLight}
              estilo={petEstilo}
              corPeticao={petCor}
              agentType={agentMeta?.key || fluxoAtivo?.agentKey || null}
              compact
            />
          </div>
        </div>
      )}
    </PageContainer>
  )
}
