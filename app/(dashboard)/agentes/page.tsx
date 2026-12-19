'use client'
import { showToast } from '@/lib/ui/toast'
import { apiFetch, reportarErro } from '@/lib/erros'
import type { Database } from '@/lib/supabase/database.types'

import {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
  Suspense,
  type Dispatch,
  type SetStateAction,
} from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEscapeKey } from '@/lib/use-escape-key'
import { useFocusTrap } from '@/lib/use-focus-trap'
import { MarpleModalPortal } from '@/components/ui/MarpleModalPortal'
import {
  emitirLimitePlano,
  useLimitePlanoModal,
} from '@/components/planos/LimitePlanoProvider'
import { ehPlanLimitReached } from '@/lib/planos/plan-limite'
import { fetchConsumoComLimite } from '@/lib/planos/consumo-fetch'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ChevronDown,
  Search,
  CheckCircle2,
  X,
  Upload,
  Plus,
  Trash2,
  Scale,
  Eye,
  FileText,
} from 'lucide-react'
import {
  FormSection,
  FormField,
} from '@/components/ia/peticao/form'
import { createBrowserClient } from '@supabase/ssr'
import { MeusAgentesCard, type AgenteCardItem } from '@/components/agentes/MeusAgentesCard'
import { AgenteCatalogCard } from '@/components/agentes/AgenteCatalogCard'
import { AgentesEstado } from '@/components/agentes/AgentesEstado'
import {
  StatusAnimado,
  ETAPAS_GERAR_PETICAO,
  ETAPAS_IMPORTAR_PDF,
} from '@/components/ui/StatusAnimado'
import { FormularioSmRural } from '@/components/agentes/FormularioSmRural'
import { FormularioSeguroDefeso } from '@/components/agentes/FormularioSeguroDefeso'
import { SeguroDefesoTelaResultado } from '@/components/agentes/SeguroDefesoTelaResultado'
import { FormularioAgenteGenerico } from '@/components/agentes/FormularioAgenteGenerico'
import { AGENT_SEGURO_DEFESO } from '@/lib/seguro-defeso/constantes'
import { tituloDocumentoSeguroDefeso } from '@/lib/seguro-defeso/nomes'
import { lerPosicaoPreferida } from '@/lib/folha-rosto/preferencia'
import {
  flexionarEstadoCivilSd,
  flexionarNacionalidadeSd,
  flexionarProfissaoSd,
  formSdTemPreenchimento,
  isoParaDataBr,
  nascidoAFromSexoCadastro,
  limparRascunhoSd,
  novoDraftIdSd,
} from '@/lib/seguro-defeso/form-helpers'
import {
  formSeguroDefesoTemErros,
  mensagemTextosAdvogadoPendentes,
  primeiroErroFormSeguroDefeso,
  textosAdvogadoPendentesSeguroDefeso,
  validarFormularioSeguroDefeso,
  type ErrosFormSeguroDefeso,
} from '@/lib/seguro-defeso/validar'
import {
  LABELS_CAMPOS_SEGURO_DEFESO,
  camposFormPendenciaSeguroDefeso,
} from '@/lib/seguro-defeso/montar-conteudo'
import { resumirCamposImportadosSd } from '@/lib/seguro-defeso/auto-preenchimento'
import { RegrasElegibilidadeResumo } from '@/components/peticao/RegrasElegibilidadeResumo'
import { AlertasConsistenciaPeca } from '@/components/peticao/AlertasConsistenciaPeca'
import { alertasConsistenciaPeca } from '@/lib/validacao/consistenciaPeca'
import { PeticaoEditorComPreview } from '@/components/peticao/PeticaoEditorComPreview'
import { PetitionLivePreview } from '@/components/peticao/PetitionLivePreview'
import { EtapaRevisarConfirmar } from '@/components/peticao/EtapaRevisarConfirmar'
import type { DadosAdvogadoPeticao, EstiloPeticao } from '@/lib/peticao-export'
import { normalizarEstiloPeticao } from '@/lib/peticao-export'
import { canonicalizarMarcadoresSm, flexionarAtividadeTimeline, injetarTimelineNoTexto, montarOptsPosProcessarSmRural, montarTimelineDataPadrao, posProcessarPeticaoSmRural, slugArquivoPeticaoSm, type TimelineData } from '@/lib/peticao-sm-rural'
import {
  camposCompletarPendentesSm,
  eventosRevisaoSeguroDefeso,
  eventosRevisaoSmRural,
} from '@/lib/peticao/eventos-revisao'
import {
  aplicarSugestoesSeVazio,
  CAMPOS_ESCRITA_SM_RURAL,
  colchetesParaCompletar,
  normalizarCamposSmRuralLegados,
  valoresIniciaisSugestoesSmRural,
} from '@/lib/agentes/sm-rural-campos'
import { BarraPendenciasSm } from '@/components/agentes/BarraPendenciasSm'
import { BarraModeloPreenchimento } from '@/components/modelos-preenchimento/BarraModeloPreenchimento'
import { CHAVE_FORM_POSICAO_FOLHA } from '@/lib/folha-rosto/posicao'
import type { PosicaoFolhaRosto } from '@/lib/folha-rosto/posicao'
import {
  ALERTA_SEM_PROVA_ATIVIDADE_RURAL,
  detectarDocsProvaAtividadeRural,
  PROVAS_OPCOES_SM_RURAL,
} from '@/lib/peticoes/provas-rurais-sm'
import { marcarPeticaoAtiva, consumirFilaPeticao, PETICAO_INSERIR_EVENT, PETICAO_CHANNEL } from '@/lib/peticao-sessao'
import {
  consumirContextoPeticao,
  consumirIaFormPrefill,
  EXTRACAO_PETICAO_KEY,
  IA_FORM_PREFILL_KEY,
} from '@/lib/extracao-documento-pdf'
import {
  consumirPendingOpenAgent,
  limparRascunhoFormIa,
} from '@/lib/ia/rascunho-form'
import {
  extrairContextoDoCaso,
  validarClienteParaPeticao,
} from '@/lib/cliente-peticao'
import { formatarEnderecoAutorPeticao, formatarEnderecoQualificacao, formatarMunicipioUfAutor } from '@/lib/formatar-endereco'
import { useCepAutofill } from '@/hooks/useCepAutofill'
import { usePeticaoGate } from '@/components/peticao/PeticaoGateProvider'
import { useConfirmarSaida } from '@/hooks/useConfirmarSaida'
import { ModalAlteracoesNaoSalvas } from '@/components/rascunhos/ModalAlteracoesNaoSalvas'
import { fingerprintRascunhoPeca } from '@/lib/rascunhos-peca/serializar'
import type { DadosRascunhoPeca, RascunhoPecaDetalhe } from '@/lib/rascunhos-peca/tipos'
import { tituloPadraoRascunhoPeca } from '@/lib/rascunhos-peca/titulo'
import {
  buscarSubsecao,
  formatarSubsecaoUf,
} from '@/lib/jurisdicao/subsecoes'
import { normalizarFormAtividadeSeguradoEspecial } from '@/lib/agentes/atividade-segurado-especial'
import { trfPorUf } from '@/lib/jurisdicao/trf'
import {
  escolherOabParaPeticao,
  type LawyerOab,
} from '@/lib/lawyer-oabs'
import {
  formSmTemErros,
  primeiroErroFormSm,
  validarFormularioSm,
  avisoPrescricaoQuinquenal,
  type ErrosFormSm,
} from '@/lib/validar-form-peticao'
import {
  geracaoSmBloqueadaPorSexo,
  tipoCasoSmFromForm,
} from '@/lib/agentes/salario-maternidade-sexo'
import {
  avaliarRegrasElegibilidade,
  errosPorCampoDeBloqueios,
  podeGerarComRegras,
  type ClienteRegrasPeticao,
  type ResultadoRegras,
} from '@/lib/peticoes/regras-elegibilidade'
import {
  TIPOS_DOCUMENTO_AGENTE,
  isTipoDocumentoAgente,
  rotuloTipoDocumentoAgente,
  tipoDocumentoAgentePorId,
  type TipoDocumentoAgenteId,
} from '@/lib/agentes/tipos-documento-agente'
import {
  AREAS_AGENTES as AREAS,
  GRUPOS_AGENTES,
  encontrarAgenteNoCatalogo,
  gruposDoFiltro,
  rotuloDoFiltro,
} from '@/lib/agentes/catalogo'
import {
  agruparHitsPorGrupo,
  filtrarAgentesCatalogo,
} from '@/lib/agentes/busca-catalogo'
import { ATALHOS_BUSCA_MODELOS } from '@/lib/busca-texto'
import { ICONE_GRUPO_MAP, iconeDoAgente } from '@/lib/agentes/icones-catalogo'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageTitle } from '@/components/ui/PageTitle'
import { MiniTourOnMount } from '@/components/tutorial/MiniTourOnMount'

const supabase = createBrowserClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)

const GRUPOS = GRUPOS_AGENTES.map(g => ({
  ...g,
  icon: ICONE_GRUPO_MAP[g.icon],
}))

/** Apaga cópias locais do formulário. Não mexe nos rascunhos salvos no banco. */
function limparCopiasLocaisFormularioPeca(agentKey?: string | null) {
  try {
    sessionStorage.removeItem(IA_FORM_PREFILL_KEY)
    sessionStorage.removeItem(EXTRACAO_PETICAO_KEY)
    sessionStorage.removeItem('marple:pending-open-agent')
    const chaves: string[] = []
    for (let i = 0; i < sessionStorage.length; i++) {
      const chave = sessionStorage.key(i)
      if (chave && chave.startsWith('marple:ia-rascunho:')) chaves.push(chave)
    }
    for (const chave of chaves) sessionStorage.removeItem(chave)
  } catch {
    /* ignore */
  }
  try {
    limparRascunhoSd(agentKey || AGENT_SEGURO_DEFESO)
  } catch {
    /* ignore */
  }
}

function AgentesRouteRedirect() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  useEffect(() => {
    if (pathname !== '/agentes') return
    const q = new URLSearchParams(searchParams.toString())
    q.set('tab', 'fluxos')
    router.replace(`/gerar-peca?${q.toString()}`)
  }, [pathname, router, searchParams])
  return (
    <div className="min-h-[40vh] flex items-center justify-center">
      <div
        className="w-8 h-8 rounded-full border-2 animate-spin"
        style={{ borderColor: '#D4AF37', borderTopColor: 'transparent' }}
      />
    </div>
  )
}

export default function AgentesPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <div
            className="w-8 h-8 rounded-full border-2 animate-spin"
            style={{ borderColor: '#D4AF37', borderTopColor: 'transparent' }}
          />
        </div>
      }
    >
      <AgentesRouteRedirect />
    </Suspense>
  )
}

export function AgentesPageContent({ embedded = false }: { embedded?: boolean }) {
  const router = useRouter()
  const { runWithPeticaoGate } = usePeticaoGate()
  const limitePlanoModal = useLimitePlanoModal()
  const [openGroups, setOpenGroups] = useState<number[]>([1])
  const [search, setSearch] = useState('')
  const [categoriaFiltro, setCategoriaFiltro] = useState('Todos')
  const [selectedAgent, setSelectedAgent] = useState<any>(null)
  const [tab, setTab] = useState<'pdf' | 'form' | 'preview'>('form')
  const [contexto, setContexto] = useState('')
  /** Observações da ficha do cliente — não entram no prompt da petição. */
  const [observacoesCliente, setObservacoesCliente] = useState('')
  const [formData, setFormData] = useState<Record<string, string>>({})
  const [formErrors, setFormErrors] = useState<ErrosFormSm>({})
  const [alertasAbrirSinal, setAlertasAbrirSinal] = useState(0)
  const [alertasFecharSinal, setAlertasFecharSinal] = useState(0)
  const [userId, setUserId] = useState<string | null>(null)
  const [resumoImportPdf, setResumoImportPdf] = useState<{
    preenchidos: number
    conferir: number
    campos: string[]
  } | null>(null)
  const [regrasResultado, setRegrasResultado] = useState<ResultadoRegras | null>(
    null,
  )
  const [ignorarAvisosRegras, setIgnorarAvisosRegras] = useState(false)
  const [provas, setProvas] = useState<string[]>([])
  const [imagensProva, setImagensProva] = useState<File[]>([])
  const [imagensPreview, setImagensPreview] = useState<string[]>([])
  const [streaming, setStreaming] = useState(false)
  const [progressStage, setProgressStage] = useState<
    'analisando' | 'redigindo' | 'montando_pdf' | 'persistindo' | null
  >(null)
  const [result, setResult] = useState('')
  const [uploading, setUploading] = useState(false)
  const [selectedClient, setSelectedClient] = useState('')
  const [clientes, setClientes] = useState<any[]>([])
  const [selectedClientId, setSelectedClientId] = useState('')
  const [customAgents, setCustomAgents] = useState<any[]>([])
  const [showCustomForm, setShowCustomForm] = useState(false)
  const [customName, setCustomName] = useState('')
  const [customInstrucoes, setCustomInstrucoes] = useState('')
  const [customDocType, setCustomDocType] = useState<TipoDocumentoAgenteId | ''>('')
  const [customDocTypeLabel, setCustomDocTypeLabel] = useState('')
  const [customFile, setCustomFile] = useState<File | null>(null)
  const [uploadingCustom, setUploadingCustom] = useState(false)
  const [customError, setCustomError] = useState('')
  const [selectedCustom, setSelectedCustom] = useState<any>(null)
  const [customFormData, setCustomFormData] = useState<Record<string, string>>({})
  const [customResult, setCustomResult] = useState('')
  const [loadingCustom, setLoadingCustom] = useState(false)
  const [corPeticao, setCorPeticao] = useState('#1d4ed8')
  const [estiloPeticao, setEstiloPeticao] = useState<EstiloPeticao>('moderno')
  const [advPeticao, setAdvPeticao] = useState<DadosAdvogadoPeticao>({})
  const [lawyerOabs, setLawyerOabs] = useState<LawyerOab[]>([])
  /** Etapa do modal único: form | revisar (nunca segundo overlay). */
  const [modalEtapa, setModalEtapa] = useState<'form' | 'revisar'>('form')
  const [erroGeracao, setErroGeracao] = useState<string | null>(null)
  const [subsecaoManual, setSubsecaoManual] = useState(false)
  const atualizarEnderecoAutorRef = useRef<(patch: Record<string, string>) => void>(() => {})
  const { loading: cepLoading, erro: cepErro } = useCepAutofill({
    cep: formData.autor_cep || '',
    logradouroAtual: formData.autor_logradouro,
    bairroAtual: formData.autor_bairro,
    onApply: (end) => {
      atualizarEnderecoAutorRef.current({
        autor_logradouro: end.logradouro,
        autor_bairro: end.bairro,
        autor_municipio: end.cidade,
        autor_uf: end.uf,
        autor_cep: end.cep,
      })
    },
  })
  const [carregandoLista, setCarregandoLista] = useState(true)
  const [clienteLinkErro, setClienteLinkErro] = useState<string | null>(null)
  const [clienteLinkAviso, setClienteLinkAviso] = useState<string | null>(null)
  const [docFileName, setDocFileName] = useState('peticao')
  const [resultDocumentId, setResultDocumentId] = useState<string | null>(null)
  const [modalPreviewCollapsed, setModalPreviewCollapsed] = useState(false)
  const pendingClienteIdRef = useRef('')
  const clienteAplicadoRef = useRef(false)
  const modalDialogRef = useRef<HTMLDivElement>(null)
  const formDataRef = useRef(formData)
  formDataRef.current = formData
  const baselineRascunhoRef = useRef('')
  const baselineSnapshotRef = useRef<DadosRascunhoPeca | null>(null)
  const [rascunhoPecaId, setRascunhoPecaId] = useState<string | null>(null)
  const rascunhoPecaIdRef = useRef<string | null>(null)
  rascunhoPecaIdRef.current = rascunhoPecaId
  const [rascunhoTitulo, setRascunhoTitulo] = useState('')
  const provasRef = useRef(provas)
  provasRef.current = provas
  const contextoRef = useRef(contexto)
  contextoRef.current = contexto
  const observacoesClienteRef = useRef(observacoesCliente)
  observacoesClienteRef.current = observacoesCliente
  const estiloPeticaoRef = useRef(estiloPeticao)
  estiloPeticaoRef.current = estiloPeticao
  const corPeticaoRef = useRef(corPeticao)
  corPeticaoRef.current = corPeticao
  const selectedClientIdRef = useRef(selectedClientId)
  selectedClientIdRef.current = selectedClientId
  const subsecaoManualRef = useRef(subsecaoManual)
  subsecaoManualRef.current = subsecaoManual

  const estadoModeloPreenchimento = useMemo(
    () => ({
      formData,
      contexto,
      observacoesCliente,
      provas,
      estiloPeticao,
      corPeticao,
    }),
    [
      formData,
      contexto,
      observacoesCliente,
      provas,
      estiloPeticao,
      corPeticao,
    ],
  )

  const aplicarModeloPreenchimentoNoForm = useCallback(
    (patch: {
      formData: Record<string, string>
      contexto: string
      observacoesCliente?: string
      provas?: string[]
      estiloPeticao?: EstiloPeticao
      corPeticao?: string
    }) => {
      setFormData(prev => ({ ...prev, ...patch.formData }))
      setContexto(patch.contexto)
      if (patch.observacoesCliente !== undefined) {
        setObservacoesCliente(patch.observacoesCliente)
      }
      if (patch.provas) setProvas(patch.provas)
      if (patch.estiloPeticao) setEstiloPeticao(patch.estiloPeticao)
      if (patch.corPeticao) setCorPeticao(patch.corPeticao)
    },
    [],
  )

  const searchParams = useSearchParams()

  const montarSnapshotRascunho = useCallback((): DadosRascunhoPeca => {
    return {
      formData: { ...formDataRef.current },
      provas: [...provasRef.current],
      contexto: contextoRef.current,
      observacoesCliente: observacoesClienteRef.current,
      estiloPeticao: estiloPeticaoRef.current,
      corPeticao: corPeticaoRef.current,
      selectedClientId: selectedClientIdRef.current,
      subsecaoManual: subsecaoManualRef.current,
    }
  }, [])

  const sincronizarBaselineRascunho = useCallback(() => {
    const snap = montarSnapshotRascunho()
    baselineSnapshotRef.current = snap
    baselineRascunhoRef.current = fingerprintRascunhoPeca(snap)
  }, [montarSnapshotRascunho])

  const formularioPecaSujo = useMemo(() => {
    if (!selectedAgent || modalEtapa !== 'form' || streaming) return false
    return (
      fingerprintRascunhoPeca(montarSnapshotRascunho()) !== baselineRascunhoRef.current
    )
  }, [
    selectedAgent,
    modalEtapa,
    streaming,
    formData,
    provas,
    contexto,
    observacoesCliente,
    estiloPeticao,
    corPeticao,
    selectedClientId,
    subsecaoManual,
    montarSnapshotRascunho,
  ])

  const salvarRascunhoPecaForm = useCallback(async (): Promise<boolean> => {
    if (!selectedAgent?.key) return false
    const officeId = advPeticao.office_id
    if (!officeId) {
      showToast('Vincule-se a um escritório para salvar rascunhos.')
      return false
    }
    const dados = montarSnapshotRascunho()
    const nomeCli = (dados.formData.nome || '').trim() || null
    const titulo =
      rascunhoTitulo.trim() ||
      tituloPadraoRascunhoPeca(String(selectedAgent.key), nomeCli)
    try {
      const res = await apiFetch('/api/rascunhos-peca', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        avisar: false,
        body: JSON.stringify({
          id: rascunhoPecaIdRef.current,
          tipo_peca: selectedAgent.key,
          titulo,
          dados,
        }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        rascunho?: { id: string; titulo: string }
        error?: string
      }
      if (!res.ok) {
        const detalhe = String(json.error || 'Não foi possível salvar o rascunho.')
        const relatorio = reportarErro(detalhe, {
          statusHttp: res.status,
          rotaApi: '/api/rascunhos-peca',
          metodo: 'POST',
        })
        showToast(`${detalhe} (${relatorio.codigo})`)
        return false
      }
      if (json.rascunho?.id) {
        setRascunhoPecaId(json.rascunho.id)
        setRascunhoTitulo(json.rascunho.titulo || titulo)
      }
      sincronizarBaselineRascunho()
      showToast('Rascunho salvo')
      window.dispatchEvent(new Event('marple:rascunhos-atualizados'))
      return true
    } catch (err) {
      const relatorio = reportarErro(err, {
        rotaApi: '/api/rascunhos-peca',
        metodo: 'POST',
      })
      showToast(`Não foi possível salvar o rascunho. (${relatorio.codigo})`)
      return false
    }
  }, [selectedAgent?.key, advPeticao.office_id, montarSnapshotRascunho, rascunhoTitulo, sincronizarBaselineRascunho])

  const limparEstadoRascunhoPeca = useCallback(() => {
    setRascunhoPecaId(null)
    setRascunhoTitulo('')
    baselineRascunhoRef.current = ''
    baselineSnapshotRef.current = null
  }, [])

  const zerarFormularioLocal = useCallback(
    (agentKey?: string | null) => {
      const key = String(agentKey || '')
      const isSm = key.includes('salario-maternidade')
      const isSd = key === AGENT_SEGURO_DEFESO
      setFormData(
        isSm
          ? {
              sexo_parte_autora: 'feminino',
              ...valoresIniciaisSugestoesSmRural(),
            }
          : isSd
            ? {
                _draft_id: novoDraftIdSd(),
                nacionalidade: 'brasileiro(a)',
              }
            : {},
      )
      setFormErrors({})
      setProvas([])
      setContexto(isSm ? String(valoresIniciaisSugestoesSmRural().contexto || '') : '')
      setObservacoesCliente(
        isSm ? String(valoresIniciaisSugestoesSmRural().observacoes_cliente || '') : '',
      )
      setSelectedClientId('')
      setSelectedClient('')
      setSubsecaoManual(false)
      setResult('')
      setResultDocumentId(null)
      setImagensProva([])
      setImagensPreview([])
      pendingClienteIdRef.current = ''
      limparCopiasLocaisFormularioPeca(key)
      limparEstadoRascunhoPeca()
      try {
        router.replace('/gerar-peca?tab=fluxos', { scroll: false })
      } catch {
        /* ignore */
      }
    },
    [limparEstadoRascunhoPeca, router],
  )

  const descartarAlteracoesRascunho = useCallback(() => {
    zerarFormularioLocal(selectedAgent?.key ? String(selectedAgent.key) : '')
  }, [selectedAgent?.key, zerarFormularioLocal])

  const novaPeticaoLimparTudo = useCallback(() => {
    zerarFormularioLocal(selectedAgent?.key ? String(selectedAgent.key) : '')
    queueMicrotask(() => sincronizarBaselineRascunho())
  }, [selectedAgent?.key, sincronizarBaselineRascunho, zerarFormularioLocal])

  const removerRascunhoPecaAtual = useCallback(async () => {
    const id = rascunhoPecaIdRef.current
    if (!id) return
    try {
      await fetch(`/api/rascunhos-peca/${id}`, {
        method: 'DELETE',
        credentials: 'include',
      })
      window.dispatchEvent(new Event('marple:rascunhos-atualizados'))
    } catch {
      /* ignore */
    }
    limparEstadoRascunhoPeca()
  }, [limparEstadoRascunhoPeca])

  const aplicarDadosRascunhoPeca = useCallback(
    (detalhe: RascunhoPecaDetalhe) => {
      const d = detalhe.dados
      setFormData(d.formData)
      setFormErrors({})
      setProvas(d.provas)
      setContexto(d.contexto)
      setObservacoesCliente(d.observacoesCliente)
      setEstiloPeticao(d.estiloPeticao)
      setCorPeticao(d.corPeticao)
      if (d.subsecaoManual !== undefined) setSubsecaoManual(d.subsecaoManual)
      setRascunhoPecaId(detalhe.id)
      setRascunhoTitulo(detalhe.titulo)
      if (d.selectedClientId) {
        pendingClienteIdRef.current = d.selectedClientId
        setSelectedClientId(d.selectedClientId)
        queueMicrotask(() => void selecionarCliente(d.selectedClientId))
      }
      queueMicrotask(() => sincronizarBaselineRascunho())
    },
    // selecionarCliente estável o suficiente após montagem
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sincronizarBaselineRascunho],
  )

  const fecharModalAgenteInterno = useCallback(() => {
    zerarFormularioLocal(selectedAgent?.key ? String(selectedAgent.key) : '')
    setSelectedAgent(null)
    setModalEtapa('form')
    setErroGeracao(null)
    setTab('form')
    marcarPeticaoAtiva(false)
  }, [selectedAgent?.key, zerarFormularioLocal])

  const { modal: modalSaida, executarSaida } = useConfirmarSaida({
    ativo: Boolean(selectedAgent) && modalEtapa === 'form' && !streaming,
    sujo: formularioPecaSujo,
    salvarRascunho: salvarRascunhoPecaForm,
    descartarAlteracoes: descartarAlteracoesRascunho,
  })

  const fecharModalAgente = useCallback(() => {
    if (streaming) return
    if (modalEtapa === 'revisar') {
      if (
        typeof window !== 'undefined' &&
        !window.confirm('Sair da revisão sem gerar?')
      ) {
        return
      }
      setModalEtapa('form')
      setErroGeracao(null)
      return
    }
    executarSaida(fecharModalAgenteInterno)
  }, [modalEtapa, streaming, executarSaida, fecharModalAgenteInterno])

  const fecharFormCustom = useCallback(() => {
    setShowCustomForm(false)
    setCustomError('')
    setCustomDocType('')
    setCustomDocTypeLabel('')
  }, [])

  useEscapeKey(Boolean(selectedAgent) && !streaming, fecharModalAgente)
  useEscapeKey(showCustomForm && !selectedAgent, fecharFormCustom)
  useFocusTrap(modalDialogRef, Boolean(selectedAgent) && !streaming)

  useEffect(() => {
    if (!selectedAgent) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [selectedAgent])

  // Mantém preview/export com a OAB escolhida no formulário.
  useEffect(() => {
    if (!formData.oab_number && !formData.oab_uf) return
    setAdvPeticao((prev) => ({
      ...prev,
      oab_number: formData.oab_number || prev.oab_number,
      oab_uf: formData.oab_uf || prev.oab_uf,
    }))
  }, [formData.oab_number, formData.oab_uf])

  const [isLight, setIsLight] = useState(false)
  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    async function loadUserAndCustomAgents() {
      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) return
        setUserId(user.id)
        const { data: lawyerRaw } = await supabase.from('lawyers').select('*').eq('id', user.id).maybeSingle()
        const lawyer = lawyerRaw as Record<string, any> | null
        const { data: oabsRaw } = await supabase
          .from('lawyer_oabs')
          .select('*')
          .eq('lawyer_id', user.id)
          .order('is_principal', { ascending: false })
        const oabs = (oabsRaw || []) as LawyerOab[]
        setLawyerOabs(oabs)
        const oabInicial = escolherOabParaPeticao(oabs, null, {
          oab_number: lawyer?.oab_number || lawyer?.oab,
          oab_uf: lawyer?.oab_uf,
        })
        setCorPeticao(lawyer?.cor_peticao || '#1d4ed8')
        // estilo_peticao pendente de migration — default moderno
        setEstiloPeticao(normalizarEstiloPeticao(undefined))
        let office: {
          nome?: string | null
          logo_url?: string | null
          email_intimacao?: string | null
          telefone?: string | null
          cidade?: string | null
          uf?: string | null
          oab_sociedade?: string | null
        } | null = null
        if (lawyer?.office_id) {
          const { data: officeRow } = await supabase
            .from('offices')
            .select('nome, logo_url, email_intimacao, telefone, cidade, uf, oab_sociedade')
            .eq('id', lawyer.office_id)
            .maybeSingle()
          office = officeRow
        }
        const logoEscritorio = String(office?.logo_url || '').trim()
        const logoAdvogado = String(lawyer?.logo_url || '').trim()
        setAdvPeticao({
          name: lawyer?.nome_completo || lawyer?.name || '',
          office_name: office?.nome || lawyer?.office_name,
          office_id: lawyer?.office_id || null,
          oab_number: oabInicial?.numero || lawyer?.oab_number || lawyer?.oab || '',
          oab_uf: oabInicial?.uf || lawyer?.oab_uf,
          oab_sociedade: office?.oab_sociedade || null,
          email: office?.email_intimacao || lawyer?.email,
          whatsapp: office?.telefone || lawyer?.whatsapp || lawyer?.phone,
          phone: office?.telefone || lawyer?.phone,
          cidade: office?.cidade || lawyer?.cidade,
          estado: office?.uf || lawyer?.estado || lawyer?.oab_uf,
          logo_url: logoEscritorio || logoAdvogado || null,
          banner_url: lawyer?.banner_url,
          signature_url: lawyer?.signature_url,
          cor_peticao: lawyer?.cor_peticao,
          estilo_peticao: 'moderno',
          endereco_citacao_inss: lawyer?.endereco_citacao_inss || '',
        })
        if (oabInicial) {
          setFormData((prev) => ({
            ...prev,
            oab_number: prev.oab_number || oabInicial.numero,
            oab_uf: prev.oab_uf || oabInicial.uf,
            ...(oabInicial.id ? { oab_id: prev.oab_id || oabInicial.id } : {}),
          }))
        }
        setFormData((prev) => {
          if (String(prev[CHAVE_FORM_POSICAO_FOLHA] || '').trim()) return prev
          const pos = lerPosicaoPreferida({
            lawyer: lawyer as { folha_rosto_posicao?: string | null },
            office: office as { folha_rosto_posicao?: string | null },
          })
          return { ...prev, [CHAVE_FORM_POSICAO_FOLHA]: pos }
        })
        const { data: clis } = await supabase.from('clients').select('*').eq('lawyer_id', user.id).order('name')
        setClientes(clis || [])

        const { data: cAgents, error: cAgentsError } = await supabase
          .from('custom_agents')
          .select('*')
          .eq('lawyer_id', user.id)
          .order('created_at', { ascending: false })

        if (cAgentsError) {
          console.error('[agentes] custom_agents order by created_at:', cAgentsError.message)
          const { data: fallback, error: fallbackError } = await supabase
            .from('custom_agents')
            .select('*')
            .eq('lawyer_id', user.id)
          if (fallbackError) {
            console.error('[agentes] custom_agents fallback:', fallbackError.message)
            setCustomAgents([])
          } else {
            setCustomAgents(fallback || [])
          }
        } else {
          setCustomAgents(cAgents || [])
        }
      } catch (err) {
        console.error('[agentes] loadUserAndCustomAgents:', err)
        setCustomAgents([])
      } finally {
        setCarregandoLista(false)
      }
    }
    loadUserAndCustomAgents()
  }, [])

  useEffect(() => {
    // Abrir peça não restaura caso anterior. Cliente só entra se a URL pediu este cadastro.
    const clienteId = searchParams.get('clienteId') || searchParams.get('cliente')
    if (clienteId) pendingClienteIdRef.current = clienteId
    consumirContextoPeticao()
    consumirIaFormPrefill()
  }, [searchParams])

  const agenteUrlAplicadoRef = useRef(false)
  const pecaRascunhoUrlAplicadoRef = useRef(false)

  useEffect(() => {
    if (carregandoLista || pecaRascunhoUrlAplicadoRef.current) return
    const id = searchParams.get('peca_rascunho')
    if (!id) return
    pecaRascunhoUrlAplicadoRef.current = true
    let cancel = false
    ;(async () => {
      try {
        const res = await fetch(`/api/rascunhos-peca/${id}`, { credentials: 'include' })
        if (!res.ok || cancel) return
        const json = (await res.json()) as { rascunho?: RascunhoPecaDetalhe }
        const rascunho = json.rascunho
        if (!rascunho || cancel) return
        const found = encontrarAgenteNoCatalogo(rascunho.tipo_peca)
        if (!found) return
        agenteUrlAplicadoRef.current = true
        openAgentAposCota(
          { ...found.agente },
          found.grupo,
          { rascunhoCarregado: rascunho },
        )
        const q = new URLSearchParams()
        q.set('tab', 'fluxos')
        q.set('agent', rascunho.tipo_peca)
        router.replace(`/gerar-peca?${q.toString()}`, { scroll: false })
      } catch {
        /* ignore */
      }
    })()
    return () => {
      cancel = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- openAgentAposCota após carga
  }, [searchParams, carregandoLista, router])

  // Abre agente do catálogo via ?agent=<key> (ex.: IA → Seguro-Defeso / dashboard)
  // Também consome pending em sessionStorage se a query já foi limpa num remount.
  useEffect(() => {
    if (carregandoLista || agenteUrlAplicadoRef.current) return
    if (searchParams.get('peca_rascunho')) return
    const pending = consumirPendingOpenAgent()
    const agentKey = searchParams.get('agent') || pending?.agentKey || ''
    if (!agentKey) return
    const found = encontrarAgenteNoCatalogo(agentKey)
    if (!found) return
    agenteUrlAplicadoRef.current = true
    // ?rascunho= e prefill da IA não reabrem o formulário preenchido.
    if (pending?.rascunhoId) limparRascunhoFormIa(pending.rascunhoId)
    const rascunhoQuery = searchParams.get('rascunho')
    if (rascunhoQuery) limparRascunhoFormIa(rascunhoQuery)
    openAgent({ ...found.agente }, found.grupo)
    const q = new URLSearchParams()
    q.set('tab', 'fluxos')
    router.replace(`/gerar-peca?${q.toString()}`, { scroll: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- openAgent após carga da lista
  }, [searchParams, carregandoLista, router])

  // Documento existente abre em /documentos/[id], sem reencher o formulário.
  useEffect(() => {
    const resultadoId = searchParams.get('resultado') || searchParams.get('documento')
    if (!resultadoId) return
    router.replace(`/documentos/${resultadoId}`)
  }, [searchParams, router])

  // Abre agente próprio vindo da ficha do cliente (?custom=id)
  useEffect(() => {
    const customId = searchParams.get('custom')
    if (!customId || carregandoLista || customAgents.length === 0) return
    const agent = customAgents.find((a) => a.id === customId)
    if (!agent) return
    setSelectedCustom(agent)
    setCustomFormData({})
    setCustomResult('')
    setDocFileName(`peticao-${agent.name?.replace(/\s/g, '-').toLowerCase() || 'custom'}`)
  }, [searchParams, customAgents, carregandoLista])

  // Após carregar clientes: aplica seleção da URL/contexto uma vez, ou mostra erro amigável.
  useEffect(() => {
    const id = pendingClienteIdRef.current
    if (!id || carregandoLista || clienteAplicadoRef.current) return
    if (clientes.length === 0) {
      setClienteLinkErro(
        'Cliente não encontrado. Cadastre o cliente ou confira se o link está correto.',
      )
      clienteAplicadoRef.current = true
      return
    }
    const cli = clientes.find((c) => c.id === id)
    if (!cli) {
      setClienteLinkErro(
        'Cliente não encontrado ou sem permissão de acesso. Volte para Clientes e escolha outro cadastro.',
      )
      setSelectedClientId('')
      setSelectedClient('')
      clienteAplicadoRef.current = true
      return
    }
    const validacao = validarClienteParaPeticao(cli)
    if (!validacao.ok) {
      setClienteLinkErro(validacao.mensagem)
      setClienteLinkAviso(null)
      setSelectedClientId('')
      setSelectedClient('')
      clienteAplicadoRef.current = true
      return
    }
    setClienteLinkErro(null)
    setClienteLinkAviso(validacao.mensagem)
    clienteAplicadoRef.current = true
    selecionarCliente(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- aplica só na carga inicial da lista
  }, [clientes, carregandoLista])

  // A10 — sessão ativa de petição: permanece marcada enquanto o modal estiver
  // aberto (mesmo se o advogado navegar para /jurisprudencia e voltar).
  useEffect(() => {
    const ativa = Boolean(selectedAgent || selectedCustom)
    if (ativa) marcarPeticaoAtiva(true)
    else marcarPeticaoAtiva(false)
    if (!ativa) return

    function anexar(texto: string) {
      if (!texto?.trim()) return
      setResult(prev => (prev ? `${prev.trim()}\n\n${texto.trim()}` : texto.trim()))
      setCustomResult(prev => (prev ? `${prev.trim()}\n\n${texto.trim()}` : texto.trim()))
    }

    for (const t of consumirFilaPeticao()) anexar(t)

    function onInserir(e: Event) {
      const detail = (e as CustomEvent<string>).detail
      if (typeof detail === 'string') anexar(detail)
    }
    window.addEventListener(PETICAO_INSERIR_EVENT, onInserir)

    let ch: BroadcastChannel | null = null
    try {
      ch = new BroadcastChannel(PETICAO_CHANNEL)
      ch.onmessage = (ev) => {
        if (ev.data?.type === 'inserir' && typeof ev.data.texto === 'string') anexar(ev.data.texto)
      }
    } catch { /* ignore */ }

    // Não limpa marcarPeticaoAtiva(false) no unmount da página: o flag fica em
    // sessionStorage para /jurisprudencia detectar sessão ativa e enfileirar.
    return () => {
      window.removeEventListener(PETICAO_INSERIR_EVENT, onInserir)
      ch?.close()
    }
  }, [selectedAgent, selectedCustom])

  function toggleGroup(id: number) {
    setOpenGroups(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])
  }

  async function checarCotaPeticaoAntesDeAbrir(): Promise<boolean> {
    try {
      const result = await fetchConsumoComLimite('peticao-abrir', {})
      const data = (result?.data || {}) as {
        peticoes?: { usado?: number; limite?: number }
        plan?: string
        escopoCota?: string
        podeComprarPacote?: boolean
        trialExpirado?: boolean
      }
      const usado = Number(data.peticoes?.usado) || 0
      const limite = Number(data.peticoes?.limite) || 0
      if (data.trialExpirado || (limite > 0 && usado >= limite)) {
        emitirLimitePlano({
          code: 'PLAN_LIMIT_REACHED',
          recurso: 'peticoes',
          plano_atual: data.plan || 'trial',
          usado,
          limite,
          renova_em: null,
          escopo: data.escopoCota === 'office' ? 'escritorio' : 'usuario',
          pode_alterar_plano: true,
          codigo: data.trialExpirado ? 'trial_expirado' : 'cota_esgotada',
          tipo: 'peticao',
          podeComprarPacote: data.podeComprarPacote,
        })
        return false
      }
    } catch {
      /* se consumo falhar, deixa o servidor barrar na geração */
    }
    return true
  }

  function openAgent(
    agent: { key?: string; name?: string; [k: string]: unknown },
    grupo: unknown,
    opts?: {
      formOverride?: Record<string, string>
      clienteId?: string | null
      rascunhoCarregado?: RascunhoPecaDetalhe
    },
  ) {
    void checarCotaPeticaoAntesDeAbrir().then((ok) => {
      if (!ok) return
      const abrir = () => openAgentAposCota(agent, grupo, opts)
      if (
        selectedAgent &&
        String(selectedAgent.key) !== String(agent?.key || '') &&
        modalEtapa === 'form'
      ) {
        executarSaida(abrir)
        return
      }
      abrir()
    })
  }

  function openAgentAposCota(
    agent: { key?: string; name?: string; [k: string]: unknown },
    grupo: unknown,
    opts?: {
      formOverride?: Record<string, string>
      clienteId?: string | null
      rascunhoCarregado?: RascunhoPecaDetalhe
    },
  ) {
    // Abertura nova: formulário em branco. Cliente anterior e prefill órfão não entram.
    const keepClientId = opts?.rascunhoCarregado ? null : opts?.clienteId || null
    if (!opts?.rascunhoCarregado && !opts?.clienteId) {
      pendingClienteIdRef.current = ''
    }
    limparCopiasLocaisFormularioPeca(String(agent?.key || ''))
    setSelectedAgent({ ...agent, grupo })
    setModalEtapa('form')
    setErroGeracao(null)
    setResult('')
    setResultDocumentId(null)
    const isSm = String(agent?.key || '').includes('salario-maternidade')
    const isSd = String(agent?.key || '') === AGENT_SEGURO_DEFESO
    const prefillIa: Record<string, string> = {}
    const override = opts?.rascunhoCarregado ? {} : opts?.formOverride || {}
    if (!opts?.rascunhoCarregado) {
      limparEstadoRascunhoPeca()
    }
    setFormData(
      isSm
        ? (() => {
            const base = {
              sexo_parte_autora: 'feminino',
              ...valoresIniciaisSugestoesSmRural(),
              ...prefillIa,
              ...override,
            }
            const legado = normalizarCamposSmRuralLegados(base) as Record<
              string,
              string
            >
            const comAtividade = normalizarFormAtividadeSeguradoEspecial(
              Object.fromEntries(
                Object.entries(legado).map(([k, v]) => [k, String(v ?? '')]),
              ),
              String(agent?.key || 'salario-maternidade-rural'),
            )
            return aplicarSugestoesSeVazio(comAtividade)
          })()
        : isSd
          ? {
              _draft_id: novoDraftIdSd(),
              ...prefillIa,
              ...override,
              nacionalidade:
                String(override.nacionalidade || prefillIa.nacionalidade || '').trim() ||
                'brasileiro(a)',
            }
          : { ...prefillIa, ...override },
    )
    setFormErrors({})
    setProvas([])
    setContexto(
      isSm ? String(valoresIniciaisSugestoesSmRural().contexto || '') : '',
    )
    setObservacoesCliente(
      isSm ? String(valoresIniciaisSugestoesSmRural().observacoes_cliente || '') : '',
    )
    setSubsecaoManual(false)
    setSelectedClientId('')
    setSelectedClient('')
    setDocFileName(
      isSd
        ? tituloDocumentoSeguroDefeso('Cliente')
        : slugArquivoPeticaoSm('cliente'),
    )
    setTab('form')
    marcarPeticaoAtiva(true)
    if (opts?.rascunhoCarregado) {
      queueMicrotask(() => aplicarDadosRascunhoPeca(opts.rascunhoCarregado!))
    } else if (keepClientId) {
      queueMicrotask(() => selecionarCliente(keepClientId))
      queueMicrotask(() => sincronizarBaselineRascunho())
    } else {
      if (!opts?.formOverride) {
        setSelectedClientId('')
        setSelectedClient('')
      }
      queueMicrotask(() => sincronizarBaselineRascunho())
    }
  }

  async function selecionarCliente(clienteId: string) {
    setSelectedClientId(clienteId)
    if (!clienteId) {
      setSelectedClient('')
      return
    }
    let cli = clientes.find(c => c.id === clienteId)
    if (!cli) {
      const { data } = await supabase.from('clients').select('*').eq('id', clienteId).maybeSingle()
      if (!data) return
      cli = data
      setClientes((prev) => (prev.some((c) => c.id === clienteId) ? prev : [...prev, data]))
    }
    setSelectedClient(clienteId)
    setClienteLinkErro(null)
    const validacaoManual = validarClienteParaPeticao(cli)
    if (validacaoManual.ok) {
      setClienteLinkAviso(validacaoManual.mensagem)
    }
    const sexoCli = cli.sexo || cli.genero || ''
    const zonaCli =
      cli.zone === 'urban' || cli.zone === 'urbano' || cli.zone === 'Urbano'
        ? 'urbana'
        : 'rural'
    const mun = String(cli.city || '').trim()
    const uf = String(cli.state || '').trim().toUpperCase()
    const subMap = buscarSubsecao(mun, uf)
    const trfAuto = trfPorUf(uf) || ''
    const oabAuto = escolherOabParaPeticao(lawyerOabs, uf, {
      oab_number: advPeticao.oab_number,
      oab_uf: advPeticao.oab_uf,
    })
    setSubsecaoManual(!subMap)
    const caso = extrairContextoDoCaso(cli.notes)
    if (caso.contexto) {
      setContexto((prev) => prev || caso.contexto)
    }
    const isSmAgente = selectedAgent?.key?.includes('salario-maternidade')
    const isSdAgente = selectedAgent?.key === AGENT_SEGURO_DEFESO
    setFormData(prev => {
      const nascCli = String(cli.data_nascimento || cli.birth_date || '')
        .trim()
        .slice(0, 10)
      const sexoParaForm =
        sexoCli || (isSmAgente ? 'feminino' : prev.sexo_parte_autora) || ''
      const nascidoACadastro = nascidoAFromSexoCadastro(sexoCli)
      const enderecoFormatado =
        formatarEnderecoAutorPeticao({
          autor_logradouro: cli.rua || cli.address || '',
          autor_numero: cli.numero || '',
          autor_bairro: cli.bairro || '',
          autor_municipio: mun,
          autor_uf: uf,
          autor_cep: cli.cep || '',
          autor_zona: zonaCli,
        }) ||
        formatarEnderecoQualificacao(cli) ||
        ''
      // Prioridade: mensagem/rascunho já no form (prev) sobrescreve cadastro.
      // Cadastro só preenche o que ainda está vazio.
      const pick = (prevVal: string | undefined, cadVal: string) =>
        String(prevVal || '').trim() || cadVal || ''
      const next = {
        ...prev,
        nome: pick(prev.nome, cli.name || ''),
        cpf: pick(prev.cpf, cli.cpf || ''),
        rg: pick(prev.rg, cli.rg || ''),
        data_nascimento: pick(prev.data_nascimento, nascCli),
        estado_civil: isSdAgente
          ? pick(
              prev.estado_civil,
              flexionarEstadoCivilSd(
                String(cli.estado_civil || ''),
                nascidoACadastro || prev.nascido_a || '',
              ) || '',
            )
          : pick(prev.estado_civil, cli.estado_civil || ''),
        cpf_crianca: pick(prev.cpf_crianca, cli.cpf_crianca || ''),
        telefone: pick(prev.telefone, cli.phone || ''),
        email: pick(prev.email, cli.email || ''),
        autor_cep: pick(prev.autor_cep, cli.cep || ''),
        autor_logradouro: pick(prev.autor_logradouro, cli.rua || cli.address || ''),
        autor_numero: pick(prev.autor_numero, cli.numero || ''),
        autor_bairro: pick(prev.autor_bairro, cli.bairro || ''),
        autor_municipio: pick(prev.autor_municipio, mun),
        autor_uf: pick(prev.autor_uf, uf),
        // Não forçar zona do cadastro se a mensagem/rascunho já trouxe valor
        autor_zona: pick(prev.autor_zona, zonaCli || 'rural'),
        subsecao_judiciaria: pick(prev.subsecao_judiciaria, subMap || ''),
        trf: pick(prev.trf, trfAuto || ''),
        ...(oabAuto && !String(prev.oab_number || '').trim()
          ? {
              oab_number: oabAuto.numero,
              oab_uf: oabAuto.uf,
              ...(oabAuto.id ? { oab_id: oabAuto.id } : {}),
            }
          : {}),
        endereco: pick(prev.endereco, enderecoFormatado),
        sexo_parte_autora: pick(prev.sexo_parte_autora, sexoParaForm),
        profession: pick(
          prev.profession,
          flexionarAtividadeTimeline(cli.profession || '', sexoParaForm),
        ),
        atividade: pick(
          prev.atividade,
          flexionarAtividadeTimeline(cli.profession || '', sexoParaForm),
        ),
        profissao: isSdAgente
          ? pick(
              prev.profissao,
              flexionarProfissaoSd(
                String(cli.profession || prev.profession || ''),
                nascidoACadastro || prev.nascido_a || '',
              ),
            )
          : pick(
              prev.profissao,
              flexionarAtividadeTimeline(
                cli.profession || prev.profession || '',
                sexoParaForm,
              ),
            ),
        motivo_inss: pick(prev.motivo_inss, caso.motivo_inss || ''),
        clienteId,
        ...(isSdAgente
          ? {
              nascimento: pick(prev.nascimento, isoParaDataBr(nascCli) || ''),
              endereco_completo: pick(prev.endereco_completo, enderecoFormatado),
              nacionalidade: pick(
                prev.nacionalidade,
                flexionarNacionalidadeSd(
                  String(
                    (cli as { nacionalidade?: string | null }).nacionalidade ||
                      'brasileiro(a)',
                  ),
                  nascidoACadastro || prev.nascido_a || '',
                ),
              ),
              // Só preenche nascido/a do cadastro se a mensagem não trouxe
              ...(nascidoACadastro && !String(prev.nascido_a || '').trim()
                ? { nascido_a: nascidoACadastro }
                : {}),
              _preenchido_cadastro: '1',
            }
          : {}),
      }
      return next
    })
    if (oabAuto) {
      setAdvPeticao((prev) => ({
        ...prev,
        oab_number: oabAuto.numero,
        oab_uf: oabAuto.uf,
      }))
    }

    // Documentos anexados do cliente → contexto (não bloqueia a UI).
    void (async () => {
      try {
        const { data: docs } = await supabase
          .from('documents')
          .select('title, agent_type, created_at')
          .eq('client_id', clienteId)
          .order('created_at', { ascending: false })
          .limit(20)
        if (!docs?.length) return
        const lista = docs
          .map((d) => String(d.title || d.agent_type || '').trim())
          .filter(Boolean)
          .slice(0, 12)
        if (!lista.length) return
        const bloco = `Documentos anexados: ${lista.join('; ')}`
        setContexto((prev) => {
          if (prev.includes('Documentos anexados:')) return prev
          return prev ? `${prev.trim()}\n\n${bloco}` : bloco
        })
      } catch {
        /* ignore */
      }
    })()
  }

  function atualizarEnderecoAutor(patch: Record<string, string>) {
    setFormData(p => {
      const next: Record<string, string> = { ...p, ...patch }
      const mun = (next.autor_municipio || '').trim()
      const uf = (next.autor_uf || '').trim().toUpperCase()
      if ('autor_municipio' in patch || 'autor_uf' in patch) {
        const subMap = buscarSubsecao(mun, uf)
        const trfAuto = trfPorUf(uf)
        if (trfAuto) next.trf = trfAuto
        if (subMap) {
          next.subsecao_judiciaria = subMap
          setSubsecaoManual(false)
          setFormErrors(errs => ({ ...errs, subsecao_judiciaria: undefined }))
        } else if (mun && uf) {
          // Município fora da tabela: limpa e exige preenchimento manual
          next.subsecao_judiciaria = ''
          setSubsecaoManual(true)
        }
        const oabAuto = escolherOabParaPeticao(lawyerOabs, uf, {
          oab_number: advPeticao.oab_number,
          oab_uf: advPeticao.oab_uf,
        })
        if (oabAuto) {
          next.oab_number = oabAuto.numero
          next.oab_uf = oabAuto.uf
          if (oabAuto.id) next.oab_id = oabAuto.id
          setAdvPeticao((prev) => ({
            ...prev,
            oab_number: oabAuto.numero,
            oab_uf: oabAuto.uf,
          }))
        }
      }
      next.endereco = formatarEnderecoAutorPeticao(next)
      return next
    })
    if (
      'autor_municipio' in patch ||
      'autor_uf' in patch ||
      'autor_logradouro' in patch
    ) {
      const mun = (patch.autor_municipio || formData.autor_municipio || '').trim()
      const uf = (patch.autor_uf || formData.autor_uf || '').trim().toUpperCase()
      const subMap = buscarSubsecao(mun, uf)
      setFormErrors((p) => ({
        ...p,
        autor_municipio: undefined,
        autor_uf: undefined,
        autor_logradouro: undefined,
        subsecao_judiciaria: subMap
          ? undefined
          : mun && uf
            ? 'Informe a subseção judiciária competente para este município.'
            : p.subsecao_judiciaria,
      }))
    }
  }
  atualizarEnderecoAutorRef.current = atualizarEnderecoAutor

  const provasOpcoes = [...PROVAS_OPCOES_SM_RURAL]

  function confirmarPrescricaoSeNecessario(): boolean {
    const aviso = avisoPrescricaoQuinquenal(formData.data_indeferimento || '')
    if (!aviso) return true
    return window.confirm(`${aviso}\n\nDeseja continuar mesmo assim?`)
  }

  function handleImagemUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || [])
    if (!files.length) return
    setImagensProva(prev => [...prev, ...files])
    files.forEach(f => {
      const reader = new FileReader()
      reader.onload = ev => setImagensPreview(prev => [...prev, ev.target?.result as string])
      reader.readAsDataURL(f)
    })
  }

  function removerImagem(i: number) {
    setImagensProva(prev => prev.filter((_, idx) => idx !== i))
    setImagensPreview(prev => prev.filter((_, idx) => idx !== i))
  }

  function toastValidacao(msg: string, opts?: { fecharPainel?: boolean }) {
    // z-index alto — motivo visível acima do rodapé sticky / painel de pendências.
    showToast(msg, 'erro')
    if (opts?.fecharPainel) {
      setAlertasFecharSinal((n) => n + 1)
    } else {
      setAlertasAbrirSinal((n) => n + 1)
    }
  }

  const LABELS_ERRO_PETICAO: Record<string, string> = {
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
    ...LABELS_CAMPOS_SEGURO_DEFESO,
  }

  function focarCampoForm(campo: string) {
    requestAnimationFrame(() => {
      const el =
        (campo && document.querySelector(`[data-field="${campo}"]`)) ||
        document.querySelector('.peticao-form-error')
      if (!(el instanceof HTMLElement)) return
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      const focusable = el.matches('input,select,textarea,button')
        ? el
        : el.querySelector('input,select,textarea,button')
      if (focusable instanceof HTMLElement) focusable.focus()
    })
  }

  function aplicarErrosEToast(erros: ErrosFormSm | ErrosFormSeguroDefeso) {
    setFormErrors(erros as ErrosFormSm)
    const isSd =
      selectedAgent?.key === AGENT_SEGURO_DEFESO ||
      Object.keys(erros).some((k) => k in LABELS_CAMPOS_SEGURO_DEFESO)
    const textosFaltando = textosAdvogadoPendentesSeguroDefeso(erros, {
      fromErros: true,
    })
    const msgTextos = mensagemTextosAdvogadoPendentes(textosFaltando)
    if (msgTextos) {
      toastValidacao(msgTextos, { fecharPainel: isSd })
      focarCampoForm(primeiroErroFormSeguroDefeso(erros as ErrosFormSeguroDefeso))
      return
    }

    // Mesmo campo do toast e do scroll (ordem do formulário, não Object.keys).
    let key = isSd
      ? primeiroErroFormSeguroDefeso(erros as ErrosFormSeguroDefeso)
      : primeiroErroFormSm(erros as ErrosFormSm)
    const candidatos = [
      key,
      ...Object.keys(erros).filter((k) => erros[k as keyof typeof erros]),
    ]
    for (const k of candidatos) {
      if (k && document.querySelector(`[data-field="${k}"]`)) {
        key = k
        break
      }
    }
    const nomeCampo = LABELS_ERRO_PETICAO[key] || key || 'campo pendente'
    toastValidacao(`Preencha: ${nomeCampo}`, { fecharPainel: isSd })
    focarCampoForm(key)
  }

  function contextoParaIa(raw: string): string {
    const t = String(raw || '').trim()
    if (!t) return ''
    const lower = t.toLowerCase()
    const exemplos = [
      'opcional — informação relevante',
      'opcional – informação relevante',
      'descreva detalhes do caso',
      'informação relevante sobre o caso',
    ]
    if (exemplos.some((p) => lower === p || lower.startsWith(p))) return ''
    return t
  }

  function clienteParaRegras(): ClienteRegrasPeticao | null {
    const c = selectedClientId
      ? clientes.find((x) => x.id === selectedClientId)
      : null
    if (!c) return null
    return {
      name: c.name,
      cpf: c.cpf,
      birth_date: c.birth_date,
      sexo: c.sexo || c.genero || null,
      email: c.email,
      cep: c.cep,
      state: c.state,
    }
  }

  const alertasConsistencia = useMemo(() => {
    if (selectedAgent?.key === AGENT_SEGURO_DEFESO) {
      const keys = camposFormPendenciaSeguroDefeso(formData)
      return alertasConsistenciaPeca(formData, {
        camposObrigatorios: keys,
      }).map((a) => {
        if (!a.id.startsWith('obrigatorio-')) return a
        const label = LABELS_CAMPOS_SEGURO_DEFESO[a.campo] || a.campo
        return { ...a, mensagem: `Campo pendente: ${label}.` }
      })
    }
    return alertasConsistenciaPeca(formData)
  }, [formData, selectedAgent?.key])

  /** Soft alerts: "Gerar mesmo assim" só quando a validação dura já passa. */
  const podeGerarMesmoAssimConsistencia = useMemo(() => {
    if (selectedAgent?.key !== AGENT_SEGURO_DEFESO) return true
    return !formSeguroDefesoTemErros(validarFormularioSeguroDefeso(formData))
  }, [formData, selectedAgent?.key])

  const buscaHits = useMemo(
    () =>
      filtrarAgentesCatalogo(search, {
        gruposIds: gruposDoFiltro(categoriaFiltro),
      }),
    [search, categoriaFiltro],
  )

  const filteredGroups = useMemo(
    () =>
      agruparHitsPorGrupo(buscaHits).map((g) => ({
        ...g,
        icon: ICONE_GRUPO_MAP[g.icon],
      })),
    [buscaHits],
  )

  const primeiroHitBusca = buscaHits[0] ?? null
  const buscaAtiva = search.trim().length > 0

  function checarRegrasElegibilidade(opts?: {
    ignorarAvisos?: boolean
  }): boolean {
    if (!selectedAgent) return false
    const resultado = avaliarRegrasElegibilidade(
      selectedAgent.key,
      formData,
      clienteParaRegras(),
    )
    setRegrasResultado(resultado)
    if (!podeGerarComRegras(resultado, { ignorarAvisos: opts?.ignorarAvisos })) {
      const errosCampo = errosPorCampoDeBloqueios(resultado.bloqueios)
      if (Object.keys(errosCampo).length) {
        setFormErrors((p) => ({ ...p, ...errosCampo }))
      }
      const primeiro =
        resultado.bloqueios[0]?.mensagem || resultado.avisos[0]?.mensagem
      if (primeiro) toastValidacao(primeiro)
      requestAnimationFrame(() => {
        const campo =
          resultado.bloqueios[0]?.campo || resultado.avisos[0]?.campo || ''
        const el =
          (campo && document.querySelector(`[data-field="${campo}"]`)) ||
          document.querySelector('[data-testid="regras-elegibilidade-resumo"]')
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        if (el instanceof HTMLElement) el.focus?.()
      })
      return false
    }
    return true
  }

  function focarCampoFormulario(campo: string) {
    setModalEtapa('form')
    setErroGeracao(null)
    setTab('form')
    requestAnimationFrame(() => {
      const root =
        modalDialogRef.current ||
        (typeof document !== 'undefined' ? document.body : null)
      if (!root) return
      const wrap = root.querySelector(`[data-field="${campo}"]`)
      const el =
        (wrap instanceof HTMLElement &&
          (wrap.querySelector('input,select,textarea,button') as HTMLElement | null)) ||
        (wrap instanceof HTMLElement ? wrap : null) ||
        (root.querySelector(
          `[name="${campo}"], #${campo}`,
        ) as HTMLElement | null)
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      if (el && typeof el.focus === 'function') el.focus()
    })
  }

  function iniciarGeracao(opts?: { ignorarAvisos?: boolean }) {
    if (!selectedAgent) return
    const nomeManual = (formData.nome || '').trim()
    if (!selectedClient && !nomeManual) {
      aplicarErrosEToast({ nome: 'Informe o nome completo' })
      return
    }
    // Valida campos SM antes de gerar (bloqueia lixo de teclado)
    if (selectedAgent.key.includes('salario-maternidade')) {
      const erros = validarFormularioSm(formData, {
        rural: selectedAgent.key === 'salario-maternidade-rural',
        agentType: selectedAgent.key,
      })
      if (formSmTemErros(erros)) {
        aplicarErrosEToast(erros)
        return
      }
      if (!confirmarPrescricaoSeNecessario()) return
    }
    if (selectedAgent.key === AGENT_SEGURO_DEFESO) {
      const errosSd = validarFormularioSeguroDefeso(formData)
      if (formSeguroDefesoTemErros(errosSd)) {
        aplicarErrosEToast(errosSd)
        return
      }
    }
    const ignorar = Boolean(opts?.ignorarAvisos || ignorarAvisosRegras)
    if (!checarRegrasElegibilidade({ ignorarAvisos: ignorar })) return
    if (ignorar) setIgnorarAvisosRegras(true)
    void runWithPeticaoGate(() => {
      // SM rural + Seguro-Defeso: mesma etapa de revisão no modal (sem 2º overlay)
      if (
        selectedAgent.key === 'salario-maternidade-rural' ||
        selectedAgent.key === AGENT_SEGURO_DEFESO
      ) {
        setErroGeracao(null)
        setModalEtapa('revisar')
        return
      }
      void handleGenerate(null)
    })
  }

  function confirmarEGerarDaRevisao() {
    if (!selectedAgent || streaming) return
    setErroGeracao(null)
    const timeline =
      selectedAgent.key === 'salario-maternidade-rural'
        ? montarTimelineDataPadrao(formData, 'horizontal')
        : null
    void handleGenerate(timeline)
  }

  async function handleGenerate(timeline: TimelineData | null) {
    if (!selectedAgent) return
    const nomeManual = (formData.nome || '').trim()
    if (!selectedClient && !nomeManual) {
      aplicarErrosEToast({ nome: 'Informe o nome completo' })
      setModalEtapa('form')
      return
    }
    if (selectedAgent.key.includes('salario-maternidade')) {
      const erros = validarFormularioSm(formData, {
        rural: selectedAgent.key === 'salario-maternidade-rural',
        agentType: selectedAgent.key,
      })
      if (formSmTemErros(erros)) {
        setModalEtapa('form')
        aplicarErrosEToast(erros)
        return
      }
      if (!confirmarPrescricaoSeNecessario()) {
        setModalEtapa('form')
        return
      }
    }
    if (selectedAgent.key === AGENT_SEGURO_DEFESO) {
      const errosSd = validarFormularioSeguroDefeso(formData)
      if (formSeguroDefesoTemErros(errosSd)) {
        setModalEtapa('form')
        aplicarErrosEToast(errosSd)
        return
      }
    }
    if (
      !checarRegrasElegibilidade({
        ignorarAvisos: ignorarAvisosRegras,
      })
    ) {
      setModalEtapa('form')
      return
    }
    setErroGeracao(null)
    setStreaming(true)
    setProgressStage('analisando')
    setResult('')
    setResultDocumentId(null)

    // Pré-carrega logo (data URL) em paralelo à IA — não espera o fim da redação
    const logoPreload = (async () => {
      const url = String(advPeticao.logo_url || '').trim()
      if (!url || url.startsWith('data:') || !/^https?:\/\//i.test(url)) return null
      try {
        const res = await apiFetch('/api/logo-data-url', {
          avisar: false,
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url }),
        })
        if (!res.ok) return null
        const json = (await res.json()) as { dataUrl?: string }
        return json.dataUrl?.startsWith('data:image/') ? json.dataUrl : null
      } catch {
        return null
      }
    })()

    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession()
    const token = session?.access_token

    // Evita enviar `Bearer undefined`, que faz o backend retornar `unauthorized`.
    if (sessionError || !token) {
      const msgSessao = 'Sua sessão expirou. Refaça login para gerar a petição.'
      setErroGeracao(msgSessao)
      setResult('')
      showToast(msgSessao)
      setStreaming(false)
      setProgressStage(null)
      return
    }

    const veioDaRevisao =
      selectedAgent.key === 'salario-maternidade-rural' ||
      selectedAgent.key === AGENT_SEGURO_DEFESO
    let documentIdGerado: string | null = null
    const geracaoChave = crypto.randomUUID()

    try {
      const response = await apiFetch('/api/gerar-documento', {
        longRunning: true,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          agentType: selectedAgent.key,
          geracaoChave,
          formData: {
            ...(() => {
              const base: Record<string, string> = {
                ...formData,
                _geracao_chave: geracaoChave,
              }
              if (selectedAgent.key === 'salario-maternidade-rural') {
                const legado = normalizarCamposSmRuralLegados(base)
                for (const [k, v] of Object.entries(legado)) {
                  base[k] = String(v ?? '')
                }
                const comAtiv = normalizarFormAtividadeSeguradoEspecial(
                  base,
                  selectedAgent.key,
                )
                for (const [k, v] of Object.entries(comAtiv)) {
                  base[k] = String(v ?? '')
                }
                for (const c of CAMPOS_ESCRITA_SM_RURAL) {
                  if (base[c.key]) {
                    base[c.key] = colchetesParaCompletar(base[c.key])
                  }
                }
                if (contexto) {
                  base.contexto = colchetesParaCompletar(contexto)
                }
              }
              return base
            })(),
            provas,
            contexto:
              (selectedAgent.key === 'salario-maternidade-rural'
                ? colchetesParaCompletar(contextoParaIa(contexto))
                : contextoParaIa(contexto)) +
              (imagensPreview.length > 0
                ? `\n\n[${imagensPreview.length} imagem(ns) de prova anexada(s) pelo advogado]`
                : ''),
            ...(timeline
              ? {
                  timeline_estilo: timeline.estilo || 'horizontal',
                  timeline_json: JSON.stringify(timeline),
                }
              : {}),
          },
          clientId: selectedClient || null,
          clientName: nomeManual || null,
          // Separado do formData: grava em client_notes e não entra no prompt.
          observacoes: observacoesCliente.trim() || null,
          ignorarAvisos: ignorarAvisosRegras,
          cienciaAlertas: ignorarAvisosRegras,
        }),
      })

      if (!response.ok) {
        const err = await response.json().catch(() => ({}))
        if (
          ehPlanLimitReached(err) ||
          err.error === 'trial_expired' ||
          err.codigo === 'trial_expirado' ||
          err.codigo === 'cota_esgotada'
        ) {
          limitePlanoModal.abrirSeLimite({
            ...err,
            codigo: err.codigo || err.error,
            tipo: err.tipo || 'peticao',
            recurso: err.recurso || 'peticoes',
          })
          setErroGeracao(null)
          setResult('')
          setStreaming(false)
          setProgressStage(null)
          return
        }
        // Nunca gravar mensagem de erro como corpo da petição / resultado editável.
        const msgErr = String(
          err.error || 'Erro ao gerar petição. Verifique os dados do cliente.',
        )
        const relatorio = reportarErro(msgErr, {
          statusHttp: response.status,
          rotaApi: '/api/gerar-documento',
          metodo: 'POST',
        })
        const msgComCodigo = msgErr.includes('MRP-')
          ? msgErr
          : `${msgErr} (${relatorio.codigo})`
        setErroGeracao(msgComCodigo)
        setResult('')
        showToast(msgComCodigo)
        setStreaming(false)
        setProgressStage(null)
        return
      }

      const reader = response.body?.getReader()
      const decoder = new TextDecoder()
      if (!reader) {
        setErroGeracao('Resposta inválida do servidor.')
        setStreaming(false)
        setProgressStage(null)
        return
      }

      let acumulado = ''
      let buffer = ''
      let logoFromServer: string | null = null

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''

        for (const line of lines) {
          const trimmed = line.trim()
          if (!trimmed) continue
          let msg: {
            type?: string
            stage?: 'analisando' | 'redigindo' | 'montando_pdf' | 'persistindo'
            text?: string
            message?: string
            logoDataUrl?: string | null
            timings?: Record<string, number | null>
            documentId?: string | null
            title?: string | null
          }
          try {
            msg = JSON.parse(trimmed)
          } catch {
            // Fallback legado: texto puro
            acumulado += trimmed
            setResult(acumulado)
            continue
          }

          if (msg.type === 'progress' && msg.stage) {
            setProgressStage(msg.stage)
          } else if (msg.type === 'token' && typeof msg.text === 'string') {
            if (!acumulado) setProgressStage('redigindo')
            acumulado += msg.text
            setResult(acumulado)
          } else if (msg.type === 'error') {
            const errMsg = msg.message || 'A geração foi interrompida. Tente novamente.'
            if (
              errMsg === 'trial_expired' ||
              errMsg === 'trial_expirado' ||
              errMsg === 'cota_esgotada' ||
              errMsg === 'PLAN_LIMIT_REACHED'
            ) {
              limitePlanoModal.abrirSeLimite({
                codigo: errMsg === 'trial_expired' ? 'trial_expirado' : errMsg,
                tipo: 'peticao',
                recurso: 'peticoes',
                ...(msg as Record<string, unknown>),
              })
              setResult('')
              setErroGeracao(null)
            } else if (errMsg === 'cargo_sem_permissao') {
              setResult('')
              setErroGeracao('Seu cargo não permite gerar petições com estes dados.')
              showToast('Seu cargo não permite gerar petições com estes dados.')
            } else {
              setResult('')
              setErroGeracao(errMsg)
              showToast(errMsg)
            }
            setStreaming(false)
            setProgressStage(null)
            return
          } else if (msg.type === 'done') {
            if (msg.logoDataUrl?.startsWith('data:image/')) {
              logoFromServer = msg.logoDataUrl
            }
            if (msg.documentId) {
              documentIdGerado = String(msg.documentId)
              setResultDocumentId(documentIdGerado)
            }
            if (msg.title && selectedAgent.key === AGENT_SEGURO_DEFESO) {
              setDocFileName(String(msg.title))
            }
            if (msg.timings) {
              console.log('[gerar-documento] timings', msg.timings)
            }
          }
        }
      }

      // Canonicaliza marcadores SM, força subseção do formulário e citação neutra
      if (selectedAgent.key === 'salario-maternidade-rural') {
        acumulado = posProcessarPeticaoSmRural(
          canonicalizarMarcadoresSm(acumulado),
          montarOptsPosProcessarSmRural(formData, {
            provasFormulario: provas,
            enderecoCitacaoInss: advPeticao.endereco_citacao_inss || '',
          }),
        )
      }
      if (timeline) {
        const comTimeline = injetarTimelineNoTexto(acumulado, timeline)
        setResult(comTimeline)
      } else {
        setResult(acumulado)
      }
      if (selectedAgent.key === AGENT_SEGURO_DEFESO) {
        setDocFileName(
          tituloDocumentoSeguroDefeso(
            (formData.nome || '').trim() || 'Cliente',
          ),
        )
      } else {
        setDocFileName(
          slugArquivoPeticaoSm(
            (formData.nome || '').trim() || selectedAgent.nome || 'cliente',
          ),
        )
      }

      const logoData = logoFromServer || (await logoPreload)
      if (logoData) {
        setAdvPeticao((prev) => ({ ...prev, logo_url: logoData }))
      }

      if (veioDaRevisao && documentIdGerado) {
        setStreaming(false)
        setProgressStage(null)
        setModalEtapa('form')
        setSelectedAgent(null)
        marcarPeticaoAtiva(false)
        await removerRascunhoPecaAtual()
        router.push(`/documentos/${documentIdGerado}`)
        return
      }
      if (documentIdGerado && acumulado.trim()) {
        await removerRascunhoPecaAtual()
      }
      if (veioDaRevisao && !documentIdGerado && !acumulado.trim()) {
        setErroGeracao('A geração terminou sem salvar o documento.')
      }
    } catch (err) {
      const motivo =
        err instanceof TypeError && /fetch/i.test(String(err.message || ''))
          ? 'Falha de rede (Failed to fetch). Verifique a conexão e tente de novo.'
          : err instanceof Error
            ? err.message
            : 'Erro ao gerar petição. Tente novamente.'
      setResult('')
      setErroGeracao(motivo)
      showToast(motivo)
    }
    setStreaming(false)
    setProgressStage(null)
  }

  async function handlePDFUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    const fd = new FormData()
    fd.append('pdf', file)
    try {
      const res = await apiFetch('/api/extrair-pdf', {
        longRunning: true,
        method: 'POST',
        body: fd,
      })
      const data = await res.json()
      if (data && !data.error) {
        const before = { ...formDataRef.current }
        const patch: Record<string, string> = {}
        for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
          if (typeof v === 'string') patch[k] = v
          else if (v != null && typeof v !== 'object') patch[k] = String(v)
        }
        const after = { ...before, ...patch }
        const resumo = resumirCamposImportadosSd(before, after)
        setFormData(after)
        if (selectedAgent?.key === AGENT_SEGURO_DEFESO) {
          setResumoImportPdf({
            preenchidos: resumo.preenchidos.length,
            conferir: resumo.conferir.length,
            campos: [...resumo.preenchidos, ...resumo.conferir],
          })
        }
        setTab('form')
      }
    } catch {}
    setUploading(false)
  }

  async function uploadCustomAgent() {
    if (!customName || !customFile) {
      setCustomError('Preencha o nome e selecione um PDF')
      return
    }
    if (!customDocType || !isTipoDocumentoAgente(customDocType)) {
      setCustomError('Selecione o tipo de documento que este agente gera')
      return
    }
    const tipoMeta = tipoDocumentoAgentePorId(customDocType)
    if (tipoMeta?.textoLivre && !customDocTypeLabel.trim()) {
      setCustomError('Especifique o tipo de documento (texto livre)')
      return
    }
    setUploadingCustom(true)
    setCustomError('')
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const fd = new FormData()
      fd.append('file', customFile)
      fd.append('name', customName)
      fd.append('instrucoes', customInstrucoes)
      fd.append('document_type', customDocType)
      if (customDocTypeLabel.trim()) fd.append('document_type_label', customDocTypeLabel.trim())
      const res = await fetch('/api/criar-agente-custom', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${session?.access_token}` },
        body: fd,
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setCustomAgents(prev => [data.agent, ...prev])
      setShowCustomForm(false)
      setCustomName('')
      setCustomInstrucoes('')
      setCustomDocType('')
      setCustomDocTypeLabel('')
      setCustomFile(null)
    } catch (e: any) {
      setCustomError(e.message || 'Erro ao processar PDF')
    } finally {
      setUploadingCustom(false)
    }
  }

  async function excluirCustomAgent(id: string, e: React.MouseEvent) {
    e.stopPropagation()
    if (!confirm('Excluir este agente?')) return
    await supabase.from('custom_agents').delete().eq('id', id)
    setCustomAgents(prev => prev.filter(a => a.id !== id))
    if (selectedCustom?.id === id) setSelectedCustom(null)
  }

  const itensCustomAgents: AgenteCardItem[] = customAgents.map(agent => {
    const tipoMeta = tipoDocumentoAgentePorId(agent.document_type)
    const tipoRotulo = rotuloTipoDocumentoAgente(agent.document_type, agent.document_type_label)
    return {
      id: agent.id,
      nome: agent.name,
      resumo: `${(agent.fields || []).length} campos identificados`,
      meta: agent.created_at
        ? `Criado em ${new Date(agent.created_at).toLocaleDateString('pt-BR')}`
        : undefined,
      tipoDocumento: agent.document_type ? tipoRotulo : 'Tipo não informado',
      tipoDocumentoCor: tipoMeta?.cor || '#888',
      tags: agent.document_type ? [tipoRotulo] : undefined,
    }
  })

  function alternarCustomAgent(item: AgenteCardItem) {
    if (selectedCustom?.id === item.id) {
      setSelectedCustom(null)
      return
    }
    const agent = customAgents.find(a => a.id === item.id)
    if (!agent) return
    setSelectedCustom(agent)
    setCustomFormData({})
    setCustomResult('')
    setDocFileName(`peticao-${agent.name?.replace(/\s/g, '-').toLowerCase() || 'custom'}`)
  }

  async function gerarComCustom() {
    if (!selectedCustom) return
    await runWithPeticaoGate(async () => {
      setLoadingCustom(true)
      setCustomResult('')
      try {
        const { data: { session } } = await supabase.auth.getSession()
        const res = await apiFetch('/api/gerar-agente-custom', {
          longRunning: true,
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${session?.access_token}` },
          body: JSON.stringify({ agentId: selectedCustom.id, formData: customFormData }),
        })
        if (!res.ok || !res.body) throw new Error()
        const reader = res.body.getReader()
        const decoder = new TextDecoder()
        let acc = ''
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          acc += decoder.decode(value)
          setCustomResult(acc)
        }
      } catch {
        setCustomResult('')
        showToast('Erro ao gerar petição.')
      } finally {
        setLoadingCustom(false)
      }
    })
  }

  const optionStyle: React.CSSProperties = isLight
    ? { background: '#FFFFFF', color: '#1E1E1E' }
    : { background: '#111', color: '#ccc' }

  void Trash2

  const SelectedAgentIcon = selectedAgent
    ? iconeDoAgente(selectedAgent.key, selectedAgent.nome)
    : Scale

  const clientePreselecionado = selectedClientId
    ? clientes.find(c => c.id === selectedClientId)
    : null

  const bloqueioGeracaoSmSexo =
    Boolean(selectedAgent?.key?.includes('salario-maternidade')) &&
    geracaoSmBloqueadaPorSexo({
      agentType: selectedAgent?.key || '',
      sexoForm: formData.sexo_parte_autora,
      sexoClienteCadastro:
        (clientePreselecionado as { sexo?: string | null } | undefined)?.sexo ||
        (clientePreselecionado as { genero?: string | null } | undefined)
          ?.genero ||
        null,
      tipoCaso: tipoCasoSmFromForm(formData),
    })

  const sexoClienteSelecionado =
    (clientePreselecionado as { sexo?: string | null } | undefined)?.sexo ||
    (clientePreselecionado as { genero?: string | null } | undefined)?.genero ||
    null

  const resultEhErro = Boolean(result && (result.startsWith('⚠️') || result.startsWith('Erro') || result.startsWith('Sua sessão')))
  const resultConcluido = Boolean(result && !streaming && !resultEhErro)
  const mostrarResultadoSd =
    selectedAgent?.key === AGENT_SEGURO_DEFESO && resultConcluido
  const docsProvaRuralDetectados =
    selectedAgent?.key === 'salario-maternidade-rural'
      ? detectarDocsProvaAtividadeRural(provas)
      : []
  const alertaProvasRurais =
    selectedAgent?.key === 'salario-maternidade-rural' &&
    (streaming || resultConcluido) &&
    docsProvaRuralDetectados.length === 0
      ? ALERTA_SEM_PROVA_ATIVIDADE_RURAL
      : null

  const corpo = (
    <>
      {embedded && (
        <div className="flex justify-end mb-4">
          <button
            type="button"
            data-tour="peticao-gerar"
            onClick={() => setShowCustomForm(true)}
            className="btn-gold flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold whitespace-nowrap"
          >
            <Plus size={16} /> Novo fluxo
          </button>
        </div>
      )}
      {!embedded && <MiniTourOnMount id="peticao" />}

      {clienteLinkErro && (
        <div className="mb-6">
          <AgentesEstado
            variant="erro"
            titulo="Não foi possível selecionar o cliente"
            mensagem={clienteLinkErro}
            isLight={isLight}
            acao={{
              label: 'Voltar para Clientes',
              onClick: () => router.push('/clientes'),
            }}
          />
        </div>
      )}

      {!clienteLinkErro && clienteLinkAviso && (
        <div className="mb-6">
          <AgentesEstado
            variant="vazio"
            titulo="Cadastro com dados pendentes"
            mensagem={clienteLinkAviso}
            isLight={isLight}
            acao={{
              label: 'Voltar para Clientes',
              onClick: () => router.push('/clientes'),
            }}
          />
        </div>
      )}

      {!clienteLinkErro && !clienteLinkAviso && clientePreselecionado && (
        <div
          className="mb-6 flex flex-wrap items-center gap-3 px-4 py-3 rounded-2xl"
          style={{
            background: 'rgba(34,197,94,0.08)',
            border: '1px solid rgba(34,197,94,0.28)',
          }}
        >
          <CheckCircle2 size={16} color="#22C55E" aria-hidden />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
              Cliente pronto: {clientePreselecionado.name}
            </p>
            <p className="text-xs" style={{ color: isLight ? '#6B7280' : '#888' }}>
              Ao abrir um modelo, os dados serão preenchidos automaticamente — sem escolher de novo.
            </p>
          </div>
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs" style={{ color: isLight ? '#6B7280' : '#888' }}>
          Prefere clonar a formatação do seu próprio Word? Use{' '}
          <Link href="/modelos#meus-modelos" className="font-bold" style={{ color: '#D4AF37' }}>
            Meus modelos
          </Link>
          .
        </p>
      </div>

      {/* BUSCA + FILTRO DE CATEGORIA */}
      <div
        className="flex flex-col gap-3 mb-8 sm:flex-row sm:items-center sm:gap-4"
        data-tour="peticao-atalhos"
      >
        <div className="flex-1 min-w-48 relative">
          <Search size={15} color={isLight ? '#9CA3AF' : '#555'} className="absolute left-3 top-1/2 -translate-y-1/2"/>
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Escape') {
                e.preventDefault()
                setSearch('')
                return
              }
              if (e.key === 'Enter' && buscaAtiva && primeiroHitBusca) {
                e.preventDefault()
                openAgent(primeiroHitBusca.agente, primeiroHitBusca.grupo)
              }
            }}
            placeholder="Buscar modelo…"
            className="input-glass w-full h-9 pl-9 pr-4 rounded-xl text-sm outline-none"
            spellCheck={true}
            aria-label="Buscar modelo"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap sm:flex-shrink-0">
          <label htmlFor="filtro-categoria" className={`text-xs whitespace-nowrap ${isLight ? 'text-gray-500' : 'text-gray-500'}`}>
            Filtrar por categoria
          </label>
          <select id="filtro-categoria" value={categoriaFiltro} onChange={e => setCategoriaFiltro(e.target.value)}
            className="input-glass h-9 px-3 rounded-xl text-xs font-medium outline-none cursor-pointer transition-colors"
            style={{
              border: `1px solid ${categoriaFiltro === 'Todos' ? (isLight ? '#EDEDED' : 'rgba(255,255,255,0.08)') : 'rgba(212,175,55,0.45)'}`,
              color: categoriaFiltro === 'Todos' ? (isLight ? '#6B7280' : '#888') : '#D4AF37',
              maxWidth: 240,
            }}>
            <option value="Todos" style={optionStyle}>Todas as categorias</option>
            <optgroup label="Área" style={optionStyle}>
              {AREAS.map(a => (
                <option key={a.label} value={a.label} style={optionStyle}>{a.label}</option>
              ))}
            </optgroup>
            <optgroup label="Grupo" style={optionStyle}>
              {GRUPOS.map(g => (
                <option key={g.id} value={`grupo-${g.id}`} style={optionStyle}>{g.label}</option>
              ))}
            </optgroup>
          </select>
          {categoriaFiltro !== 'Todos' && (
            <button onClick={() => setCategoriaFiltro('Todos')}
              title="Remover filtro de categoria"
              className="flex items-center gap-1.5 h-9 px-3 rounded-full text-xs font-bold transition-colors hover:bg-white/5"
              style={{ background: 'rgba(212,175,55,0.12)', border: '1px solid rgba(212,175,55,0.35)', color: '#D4AF37' }}>
              {rotuloDoFiltro(categoriaFiltro)}
              <X size={12}/>
            </button>
          )}
        </div>
      </div>

        {/* MEUS AGENTES */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold flex items-center gap-2" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
              Meus modelos personalizados
              <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: 'rgba(212,175,55,0.12)', color: '#D4AF37' }}>{customAgents.length}</span>
            </h2>
          </div>

          {carregandoLista && (
            <div className="mb-4">
              <AgentesEstado
                variant="carregando"
                titulo="Carregando seus modelos…"
                mensagem="Buscando modelos personalizados e clientes vinculados."
                isLight={isLight}
              />
            </div>
          )}

          {showCustomForm && (
            <div className="peticao-form mb-4">
              <FormSection title="Criar modelo personalizado">
                <div className="peticao-form-grid-2">
                  <FormField label="Nome do modelo" required>
                    <input value={customName} onChange={e => setCustomName(e.target.value)} placeholder="Ex: Meu modelo de aposentadoria" className="input-glass w-full" spellCheck={true} />
                  </FormField>
                  <FormField label="Tipo de documento que este modelo gera" required>
                    <select
                      value={customDocType}
                      onChange={e => {
                        const v = e.target.value
                        setCustomDocType(isTipoDocumentoAgente(v) ? v : '')
                        if (!tipoDocumentoAgentePorId(v)?.textoLivre) setCustomDocTypeLabel('')
                      }}
                      className="input-glass w-full"
                    >
                      <option value="" style={optionStyle}>Selecione…</option>
                      {TIPOS_DOCUMENTO_AGENTE.map(t => (
                        <option key={t.id} value={t.id} style={optionStyle}>
                          {t.rotulo}
                        </option>
                      ))}
                    </select>
                  </FormField>
                </div>
                {customDocType && tipoDocumentoAgentePorId(customDocType)?.textoLivre && (
                  <FormField label="Especifique o tipo" required>
                    <input
                      value={customDocTypeLabel}
                      onChange={e => setCustomDocTypeLabel(e.target.value)}
                      placeholder="Ex: Petição de revisão de auxílio-acidente"
                      className="input-glass w-full"
                      spellCheck
                    />
                  </FormField>
                )}
                {customDocType && (
                  <p className="peticao-form-help">
                    Nome + tipo aparecem juntos na listagem. Este tipo associa o modelo ao botão correspondente na ficha do cliente
                    ({tipoDocumentoAgentePorId(customDocType)?.botaoCliente === 'peticao'
                      ? 'Gerar petição'
                      : tipoDocumentoAgentePorId(customDocType)?.botaoCliente === 'contrato'
                        ? 'Gerar contrato'
                        : tipoDocumentoAgentePorId(customDocType)?.botaoCliente === 'honorarios'
                          ? 'Gerar honorários'
                          : 'Outros'}).
                  </p>
                )}
                <FormField
                  label="Instruções do escritório (opcional)"
                  help="Essas instruções serão usadas em todas as petições geradas por este modelo"
                >
                  <textarea value={customInstrucoes} onChange={e => setCustomInstrucoes(e.target.value)}
                    placeholder="Ex: Sempre use linguagem formal. O escritório fica em São Luís/MA. OAB/MA 886/2016. Sempre incluir cláusula de honorários de 30%. Tom técnico mas acessível..."
                    className="input-glass w-full" spellCheck={true} />
                </FormField>
                <FormField label="PDF do modelo" required>
                  <input type="file" accept=".pdf" onChange={e => setCustomFile(e.target.files?.[0] || null)} className="input-glass w-full" style={{ paddingTop: 8 }}/>
                </FormField>
                {customError && <p className="peticao-form-error">{customError}</p>}
                <div className="peticao-form-footer" style={{ marginTop: 8 }}>
                  <button onClick={fecharFormCustom} type="button" className="peticao-btn-secondary">Cancelar</button>
                  <button onClick={uploadCustomAgent} disabled={uploadingCustom} type="button" className="peticao-btn-primary flex items-center gap-2">
                    {uploadingCustom ? 'Criando modelo…' : <><Upload size={14}/> Criar modelo</>}
                  </button>
                </div>
                {uploadingCustom && (
                  <StatusAnimado
                    ativo
                    variante="inline"
                    className="mt-2"
                    etapas={ETAPAS_IMPORTAR_PDF}
                  />
                )}
              </FormSection>
            </div>
          )}

          {!(showCustomForm && customAgents.length === 0) && (
            <MeusAgentesCard
              itens={itensCustomAgents}
              expandidoId={selectedCustom?.id ?? null}
              onToggle={alternarCustomAgent}
              onCriar={() => setShowCustomForm(true)}
              onExcluir={excluirCustomAgent}
              isLight={isLight}
              renderDetalhes={() => selectedCustom && (
                <div className="peticao-form">
                  <FormSection title="Dados do documento">
                    <div className="peticao-form-grid-2">
                      {(selectedCustom.fields || []).map((field: any) => (
                        <FormField
                          key={field.id}
                          label={field.label}
                          required={Boolean(field.required)}
                        >
                          <input
                            value={customFormData[field.id] || ''}
                            onChange={e => setCustomFormData(prev => ({ ...prev, [field.id]: e.target.value }))}
                            placeholder={field.label}
                            className="input-glass w-full"
                            spellCheck={true}
                          />
                        </FormField>
                      ))}
                    </div>
                  </FormSection>
                  <div className="peticao-form-footer">
                    <button onClick={gerarComCustom} disabled={loadingCustom} type="button" className="peticao-btn-primary flex items-center gap-2">
                      {loadingCustom
                        ? 'Gerando…'
                        : `Gerar ${rotuloTipoDocumentoAgente(selectedCustom.document_type, selectedCustom.document_type_label)}`}
                    </button>
                  </div>
                  {loadingCustom && (
                    <StatusAnimado
                      ativo
                      variante="inline"
                      className="mt-2"
                      etapas={ETAPAS_GERAR_PETICAO}
                    />
                  )}
                  {(loadingCustom || customResult) && (
                    <PeticaoEditorComPreview
                      text={customResult}
                      onChange={setCustomResult}
                      fileName={docFileName || `peticao-${selectedCustom?.name?.replace(/\s/g, '-').toLowerCase() || 'custom'}`}
                      onFileNameChange={setDocFileName}
                      estilo={estiloPeticao}
                      streaming={loadingCustom}
                      editable
                      isLight={isLight}
                      adv={advPeticao}
                      corPeticao={corPeticao}
                    />
                  )}
                </div>
              )}
            />
          )}
        </div>

      {/* GRUPOS ACCORDION */}
      <div className="space-y-3" data-tour="peticao-lista">
        {categoriaFiltro !== 'Todos' && (
          <p className="text-xs mb-4" style={{ color: '#666' }}>
            Exibindo apenas <span style={{ color: '#D4AF37' }}>{rotuloDoFiltro(categoriaFiltro)}</span>
            {' · '}
            <button onClick={() => setCategoriaFiltro('Todos')} className="underline transition-colors hover:text-white" style={{ color: '#888' }}>
              ver todas as categorias
            </button>
          </p>
        )}
        {filteredGroups.map(grupo => {
          const Icon = grupo.icon
          const isOpen = buscaAtiva || openGroups.includes(grupo.id)
          return (
            <div key={grupo.id} className="rounded-xl overflow-hidden"
              style={{ border: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.06)' }}>
              <button
                type="button"
                onClick={() => toggleGroup(grupo.id)}
                className="w-full flex items-center gap-3 h-14 px-3 sm:px-4 text-left transition-all hover:bg-black/[0.02]"
                style={{
                  background: isOpen
                    ? (isLight ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.04)')
                    : (isLight ? '#FFFFFF' : 'rgba(255,255,255,0.02)'),
                }}
              >
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
                  style={{ background: `${grupo.color}18` }}
                >
                  <Icon size={16} color={grupo.color} />
                </div>
                <span className={`flex-1 min-w-0 font-semibold text-sm truncate ${isLight ? 'text-gray-900' : 'text-white'}`}>
                  {grupo.label}
                </span>
                <span className="text-xs flex-shrink-0" style={{ color: isLight ? '#6B7280' : '#888' }}>
                  {grupo.agentes.length} modelos
                </span>
                <motion.div animate={{ rotate: isOpen ? 180 : 0 }} transition={{ duration: 0.2 }} className="flex-shrink-0">
                  <ChevronDown size={18} color="#555" />
                </motion.div>
              </button>

              <AnimatePresence>
                {isOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.25 }}
                    className="overflow-hidden"
                  >
                    <div
                      className="flex flex-col gap-1.5 px-2 sm:px-3 pb-3"
                      style={{
                        background: isLight ? '#FFFFFF' : 'rgba(0,0,0,0.15)',
                      }}
                    >
                      {grupo.agentes.map(agent => {
                        const AgentIcon = iconeDoAgente(agent.key, agent.nome)
                        return (
                          <AgenteCatalogCard
                            key={agent.key}
                            agent={agent}
                            color={grupo.color}
                            Icon={AgentIcon}
                            isLight={isLight}
                            destaqueQuery={buscaAtiva ? search : undefined}
                            onStart={() => openAgent(agent, grupo)}
                          />
                        )
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )
        })}

        {filteredGroups.length === 0 && (
          <div className="space-y-3">
            <AgentesEstado
              variant="vazio"
              titulo={
                buscaAtiva
                  ? `Nenhum modelo encontrado para "${search.trim()}"`
                  : 'Nenhum modelo encontrado'
              }
              mensagem={
                buscaAtiva
                  ? 'Tente outro termo ou use um atalho abaixo.'
                  : 'Ajuste a busca ou limpe o filtro de categoria para ver o catálogo completo.'
              }
              isLight={isLight}
              acao={{
                label: buscaAtiva ? 'Limpar busca' : 'Limpar filtros',
                onClick: () => {
                  setCategoriaFiltro('Todos')
                  setSearch('')
                },
              }}
            />
            {buscaAtiva && (
              <div className="flex flex-wrap items-center justify-center gap-2 px-2">
                {ATALHOS_BUSCA_MODELOS.map((atalho) => (
                  <button
                    key={atalho.label}
                    type="button"
                    onClick={() => setSearch(atalho.query)}
                    className="px-3 py-1.5 rounded-full text-xs font-semibold transition-colors hover:opacity-90"
                    style={{
                      background: 'rgba(212,175,55,0.12)',
                      border: '1px solid rgba(212,175,55,0.35)',
                      color: '#D4AF37',
                    }}
                  >
                    {atalho.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* MODAL DO AGENTE — portal no body (evita transform do TabTransition) */}
      <MarpleModalPortal open={Boolean(selectedAgent)}>
        {selectedAgent ? (
          <div
            className={`marple-modal-overlay ${
              mostrarResultadoSd ? 'p-0' : 'p-0 sm:p-3 md:p-4'
            }`}
            data-modal-open="true"
            style={{
              background: isLight ? 'rgba(15,15,15,0.45)' : 'rgba(0,0,0,0.85)',
              backdropFilter: 'blur(8px)',
              WebkitBackdropFilter: 'blur(8px)',
              zIndex: 200,
            }}
            onClick={mostrarResultadoSd ? undefined : fecharModalAgente}
          >
            <div
              ref={modalDialogRef}
              role="dialog"
              aria-modal="true"
              aria-label={selectedAgent.nome || 'Formulário da petição'}
              tabIndex={-1}
              className="peticao-form modal-sm-rural flex flex-col overflow-hidden max-sm:rounded-none sm:rounded-2xl outline-none"
              style={{
                width: mostrarResultadoSd ? '100vw' : 'min(1400px, 96vw)',
                height: mostrarResultadoSd ? '100dvh' : '92vh',
                maxHeight: mostrarResultadoSd ? '100dvh' : '92vh',
                background: isLight ? '#FBF7EE' : '#000000',
                border: mostrarResultadoSd
                  ? 'none'
                  : isLight
                    ? '1px solid #EDEDED'
                    : '1px solid rgba(212,175,55,0.2)',
                boxShadow: mostrarResultadoSd
                  ? 'none'
                  : isLight
                    ? '0 24px 64px rgba(0,0,0,0.18)'
                    : '0 0 80px rgba(180,120,10,0.15)',
                borderRadius: mostrarResultadoSd ? 0 : undefined,
              }}
              onClick={(e) => e.stopPropagation()}
            >

              {mostrarResultadoSd ? (
                <SeguroDefesoTelaResultado
                  text={result}
                  onChange={setResult}
                  formData={formData}
                  onFormDataChange={setFormData}
                  estilo={estiloPeticao}
                  adv={advPeticao}
                  isLight={isLight}
                  clientId={selectedClient || null}
                  clientName={(formData.nome || '').trim() || null}
                  fileName={docFileName}
                  onFileNameChange={setDocFileName}
                  documentId={resultDocumentId}
                  onDocumentIdChange={setResultDocumentId}
                  onVoltarFormulario={() => {
                    setResult('')
                    setResultDocumentId(null)
                    setTab('form')
                  }}
                  onFechar={fecharModalAgente}
                  onGerarDeNovo={() => {
                    setResult('')
                    setResultDocumentId(null)
                    setTab('form')
                  }}
                  gerandoDeNovo={streaming}
                />
              ) : modalEtapa === 'revisar' ? (
                <>
                  <div
                    className="relative px-6 pt-6 pb-3 flex-shrink-0 sticky top-0 z-10"
                    style={{ background: isLight ? '#FBF7EE' : '#000000' }}
                  >
                    <button
                      type="button"
                      onClick={fecharModalAgente}
                      data-modal-close
                      className="absolute right-4 top-4 transition-colors"
                      style={{ color: 'var(--form-muted)' }}
                      aria-label="Fechar"
                      disabled={streaming}
                    >
                      <X size={20} />
                    </button>
                    <h2 className="peticao-form-page-title">
                      {streaming ? 'Gerando petição' : 'Revisar e confirmar'}
                    </h2>
                    <p className="text-xs mt-1" style={{ color: isLight ? '#6B7280' : '#888' }}>
                      {selectedAgent.nome}
                    </p>
                  </div>
                  <div className="flex-1 min-h-0 overflow-y-auto">
                    <EtapaRevisarConfirmar
                      isLight={isLight}
                      tituloAgente={selectedAgent.nome || 'petição'}
                      eventos={
                        selectedAgent.key === AGENT_SEGURO_DEFESO
                          ? eventosRevisaoSeguroDefeso(formData)
                          : eventosRevisaoSmRural(formData)
                      }
                      avisosDatas={alertasConsistencia}
                      camposCompletar={
                        selectedAgent.key === AGENT_SEGURO_DEFESO
                          ? camposFormPendenciaSeguroDefeso(formData).map((campo) => ({
                              campo,
                              label: LABELS_CAMPOS_SEGURO_DEFESO[campo] || campo,
                            }))
                          : camposCompletarPendentesSm(formData)
                      }
                      posicaoFolha={formData[CHAVE_FORM_POSICAO_FOLHA]}
                      onPosicaoFolha={(p: PosicaoFolhaRosto) =>
                        setFormData((prev) => ({
                          ...prev,
                          [CHAVE_FORM_POSICAO_FOLHA]: p,
                        }))
                      }
                      onEditarEvento={focarCampoFormulario}
                      onVoltarEditar={() => {
                        setModalEtapa('form')
                        setErroGeracao(null)
                      }}
                      onConfirmar={confirmarEGerarDaRevisao}
                      gerando={streaming}
                      erroGeracao={erroGeracao}
                      onTentarDeNovo={confirmarEGerarDaRevisao}
                    />
                  </div>
                </>
              ) : (
              <>
              {/* Header sticky — título + X sempre visíveis */}
              {selectedAgent.key === 'salario-maternidade-rural' ? (
                <div className="relative px-6 pt-6 pb-2 flex-shrink-0 sticky top-0 z-10" style={{ background: isLight ? '#FBF7EE' : '#000000' }}>
                  {tab === 'form' && modalEtapa === 'form' ? (
                    <BarraModeloPreenchimento
                      noHeader
                      tipoPeca={selectedAgent.key}
                      isLight={isLight}
                      estado={estadoModeloPreenchimento}
                      onAplicar={aplicarModeloPreenchimentoNoForm}
                    />
                  ) : null}
                  <button
                    type="button"
                    onClick={fecharModalAgente}
                    data-modal-close
                    className="absolute right-4 top-4 transition-colors"
                    style={{ color: 'var(--form-muted)' }}
                    aria-label="Fechar"
                  >
                    <X size={20} />
                  </button>
                  <h2 className="peticao-form-page-title">Formulário da petição</h2>
                  <button
                    type="button"
                    className="peticao-btn-secondary mt-2"
                    onClick={novaPeticaoLimparTudo}
                    disabled={streaming}
                  >
                    Nova petição (limpar tudo)
                  </button>
                  <div className="peticao-form-agent">
                    <div className="peticao-form-agent-icon">
                      <SelectedAgentIcon size={18} />
                    </div>
                    <div>
                      <p className="peticao-form-agent-name">{selectedAgent.nome}</p>
                      <p className="peticao-form-agent-sub">{selectedAgent.desc}</p>
                    </div>
                  </div>
                  <div
                    className="flex mt-4 border-b"
                    style={{ borderColor: 'var(--form-border)' }}
                  >
                    {(['form', 'pdf', 'preview'] as const).map(t => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTab(t)}
                        className={`flex-1 py-2.5 text-sm font-medium transition-all ${
                          t === 'preview' ? 'min-[1200px]:hidden' : ''
                        }`}
                        style={{
                          color: tab === t ? 'var(--form-accent)' : 'var(--form-muted)',
                          borderBottom:
                            tab === t
                              ? '2px solid var(--form-accent)'
                              : '2px solid transparent',
                        }}
                      >
                        {t === 'form'
                          ? 'Preencher Manualmente'
                          : t === 'pdf'
                            ? 'Importar PDF do INSS'
                            : 'Prévia'}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div
                  className="flex-shrink-0 sticky top-0 z-10"
                  style={{ background: isLight ? '#FBF7EE' : '#000000' }}
                >
                  <div
                    className="relative flex items-start justify-between p-6 border-b"
                    style={{
                      borderColor: isLight ? '#EDEDED' : 'rgba(255,255,255,0.06)',
                    }}
                  >
                    {tab === 'form' && modalEtapa === 'form' ? (
                      <BarraModeloPreenchimento
                        noHeader
                        tipoPeca={selectedAgent.key}
                        isLight={isLight}
                        estado={estadoModeloPreenchimento}
                        onAplicar={aplicarModeloPreenchimentoNoForm}
                      />
                    ) : null}
                    <div className="flex items-center gap-3 min-w-0 pr-2">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                        style={{
                          background: `${selectedAgent.grupo.color}18`,
                          border: `1px solid ${selectedAgent.grupo.color}30`,
                        }}
                      >
                        <SelectedAgentIcon size={18} color={selectedAgent.grupo.color} />
                      </div>
                      <div className="min-w-0">
                        <div
                          className={`font-bold text-sm truncate ${isLight ? 'text-gray-900' : 'text-white'}`}
                        >
                          {selectedAgent.nome}
                        </div>
                        <div className={`text-xs truncate ${isLight ? 'text-gray-500' : 'text-gray-500'}`}>
                          {selectedAgent.desc}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="peticao-btn-secondary flex-shrink-0"
                      onClick={novaPeticaoLimparTudo}
                      disabled={streaming}
                    >
                      Nova petição (limpar tudo)
                    </button>
                    <button
                      type="button"
                      onClick={fecharModalAgente}
                      data-modal-close
                      aria-label="Fechar"
                      className={`flex-shrink-0 transition-colors ${isLight ? 'text-gray-400 hover:text-gray-900' : 'text-gray-600 hover:text-white'}`}
                    >
                      <X size={20} />
                    </button>
                  </div>
                  <div
                    className="flex border-b"
                    style={{ borderColor: isLight ? '#EDEDED' : 'rgba(255,255,255,0.06)' }}
                  >
                    {(
                      [
                        'form',
                        'pdf',
                        'preview',
                      ] as const
                    ).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTab(t)}
                        className={`flex-1 py-3 text-sm font-medium transition-all ${
                          t === 'preview' ? 'min-[1200px]:hidden' : ''
                        }`}
                        style={{
                          color: tab === t ? '#D4AF37' : isLight ? '#9CA3AF' : '#555',
                          borderBottom:
                            tab === t ? '2px solid #D4AF37' : '2px solid transparent',
                        }}
                      >
                        {t === 'form'
                          ? 'Preencher Manualmente'
                          : t === 'pdf'
                            ? 'Importar PDF do INSS'
                            : 'Prévia'}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex-1 min-h-0 flex flex-col min-[1200px]:flex-row">
                {/* COLUNA FORMULÁRIO ~58% — cabeçalho já acima; aqui: scroll + rodapé fixo no fluxo */}
                <div
                  className={`flex flex-col min-h-0 ${
                    modalPreviewCollapsed ? 'flex-1' : 'flex-1 min-[1200px]:w-[58%] min-[1200px]:flex-none'
                  }`}
                >
                  <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-6 pb-28">
                    {tab !== 'preview' ? (
                    <div className="flex items-center justify-between gap-2 mb-3 min-[1200px]:hidden">
                      <button
                        type="button"
                        onClick={() => setTab('preview')}
                        className="flex items-center gap-1.5 text-[11px] font-bold px-3 py-2 rounded-xl"
                        style={{
                          background: 'var(--form-btn-primary-bg, var(--action-primary, #D4AF37))',
                          color: 'var(--form-btn-primary-text, #18213A)',
                        }}
                      >
                        <Eye size={13} /> Ver prévia
                      </button>
                    </div>
                    ) : null}

                    {streaming && (
                      <div
                        className="mb-4 rounded-2xl px-5 py-6"
                        style={{
                          border: '1px solid rgba(212,175,55,0.35)',
                          background: 'rgba(212,175,55,0.08)',
                        }}
                      >
                        <StatusAnimado
                          ativo
                          variante="bloco"
                          etapas={ETAPAS_GERAR_PETICAO}
                        />
                      </div>
                    )}
                    {resultEhErro && (
                      <div className="mb-4">
                        <AgentesEstado
                          variant="erro"
                          titulo="Não foi possível gerar"
                          mensagem={result.replace(/^⚠️\s*/, '')}
                          isLight={isLight}
                          acao={{
                            label: 'Tentar de novo',
                            onClick: () => iniciarGeracao(),
                          }}
                        />
                      </div>
                    )}
                    {resultConcluido && (
                      <div className="mb-4">
                        <AgentesEstado
                          variant="concluido"
                          titulo="Petição gerada"
                          mensagem="Edite o texto abaixo — a prévia à direita acompanha em tempo real."
                          isLight={isLight}
                        />
                      </div>
                    )}

                    {tab === 'preview' && (
                      <div className="min-[1200px]:hidden">
                        <PetitionLivePreview
                          formData={formData}
                          adv={advPeticao}
                          streamingText={result}
                          streaming={streaming}
                          isLight={isLight}
                          estilo={estiloPeticao}
                          corPeticao={corPeticao}
                          agentType={selectedAgent?.key || null}
                          compact
                        />
                      </div>
                    )}

                    {tab === 'pdf' && (
                      <div>
                        <label className="flex flex-col items-center justify-center cursor-pointer rounded-xl transition-all"
                          style={{
                            border: '1px dashed rgba(212,175,55,0.3)',
                            background: isLight ? 'rgba(212,175,55,0.06)' : 'rgba(212,175,55,0.02)',
                            height: 160,
                          }}>
                          {uploading ? (
                            <StatusAnimado
                              ativo
                              variante="bloco"
                              etapas={ETAPAS_IMPORTAR_PDF}
                            />
                          ) : (
                            <div className="text-center">
                              <Upload size={32} color="rgba(212,175,55,0.4)" className="mx-auto mb-2"/>
                              <p className={`text-sm font-medium ${isLight ? 'text-gray-900' : 'text-white'}`}>Arraste o PDF aqui ou clique para selecionar</p>
                              <p className={`text-xs mt-1 ${isLight ? 'text-gray-400' : 'text-gray-600'}`}>Aceita .pdf — máx 10MB</p>
                            </div>
                          )}
                          <input type="file" accept=".pdf" className="hidden" onChange={handlePDFUpload}/>
                        </label>
                      </div>
                    )}

                    {tab === 'form' && (
                      <div className="space-y-4">
                        {regrasResultado &&
                        selectedAgent.key === 'salario-maternidade-rural' ? (
                          <RegrasElegibilidadeResumo
                            resultado={regrasResultado}
                            isLight={isLight}
                            gerando={streaming}
                            onGerarMesmoAssim={() =>
                              iniciarGeracao({ ignorarAvisos: true })
                            }
                            onFocarCampo={(campo) => {
                              const el = document.querySelector(
                                `[data-field="${campo}"]`,
                              )
                              if (el instanceof HTMLElement) {
                                el.scrollIntoView({
                                  behavior: 'smooth',
                                  block: 'center',
                                })
                                el.focus()
                              }
                            }}
                          />
                        ) : null}
                        {selectedAgent.key === 'salario-maternidade-rural' ? (
                          <FormularioSmRural
                            isLight={isLight}
                            formData={formData}
                            setFormData={setFormData}
                            formErrors={formErrors}
                            setFormErrors={setFormErrors}
                            provas={provas}
                            setProvas={setProvas}
                            provasOpcoes={provasOpcoes}
                            contexto={contexto}
                            setContexto={setContexto}
                            observacoesCliente={observacoesCliente}
                            setObservacoesCliente={setObservacoesCliente}
                            imagensPreview={imagensPreview}
                            handleImagemUpload={handleImagemUpload}
                            removerImagem={removerImagem}
                            estiloPeticao={estiloPeticao}
                            setEstiloPeticao={setEstiloPeticao}
                            corPeticao={corPeticao}
                            setCorPeticao={setCorPeticao}
                            cepLoading={cepLoading}
                            cepErro={cepErro}
                            atualizarEnderecoAutor={atualizarEnderecoAutor}
                            subsecaoManual={subsecaoManual}
                            setSubsecaoManual={setSubsecaoManual}
                            selectedClientId={selectedClientId}
                            clientes={clientes}
                            onSelecionarCliente={selecionarCliente}
                            oabs={lawyerOabs}
                            agentType={selectedAgent.key}
                            showFooter={false}
                            optionStyle={
                              isLight
                                ? { background: '#FFFFFF', color: '#18213A' }
                                : { background: '#121212', color: '#FFFFFF' }
                            }
                            onSalvarRascunho={() => void salvarRascunhoPecaForm()}
                            onGerar={() => iniciarGeracao()}
                            gerando={streaming}
                            geracaoBloqueada={bloqueioGeracaoSmSexo}
                            clienteSexoCadastro={sexoClienteSelecionado}
                            documentId={resultDocumentId}
                            officeId={advPeticao.office_id || null}
                            progressoLabel={
                              progressStage === 'analisando'
                                ? 'Analisando dados…'
                                : progressStage === 'montando_pdf' || progressStage === 'persistindo'
                                  ? 'Montando PDF…'
                                  : 'Redigindo…'
                            }
                          />
                        ) : selectedAgent.key === AGENT_SEGURO_DEFESO ? (
                          <FormularioSeguroDefeso
                            isLight={isLight}
                            formData={formData}
                            setFormData={setFormData}
                            formErrors={formErrors as Record<string, string | undefined>}
                            setFormErrors={
                              setFormErrors as Dispatch<
                                SetStateAction<Record<string, string | undefined>>
                              >
                            }
                            selectedClientId={selectedClientId}
                            clientes={clientes}
                            onSelecionarCliente={selecionarCliente}
                            optionStyle={
                              isLight
                                ? { background: '#FFFFFF', color: '#18213A' }
                                : { background: '#121212', color: '#FFFFFF' }
                            }
                            showFooter={false}
                            desabilitarRascunho
                            officeId={advPeticao.office_id || null}
                            clientIdParaAnexo={selectedClientId || null}
                            userId={userId}
                            resumoImportPdf={resumoImportPdf}
                            onDismissResumoImportPdf={() => setResumoImportPdf(null)}
                            onGerar={() => iniciarGeracao()}
                            gerando={streaming}
                            onLimparCliente={() => {
                              setSelectedClientId('')
                              setSelectedClient('')
                            }}
                          />
                        ) : (
                          <FormularioAgenteGenerico
                            agentKey={selectedAgent.key}
                            isLight={isLight}
                            formData={formData}
                            setFormData={setFormData}
                            formErrors={formErrors}
                            setFormErrors={setFormErrors}
                            provas={provas}
                            setProvas={setProvas}
                            provasOpcoes={provasOpcoes}
                            contexto={contexto}
                            setContexto={setContexto}
                            imagensPreview={imagensPreview}
                            handleImagemUpload={handleImagemUpload}
                            removerImagem={removerImagem}
                            estiloPeticao={estiloPeticao}
                            setEstiloPeticao={setEstiloPeticao}
                            corPeticao={corPeticao}
                            setCorPeticao={setCorPeticao}
                            selectedClientId={selectedClientId}
                            clientes={clientes}
                            onSelecionarCliente={selecionarCliente}
                            oabs={lawyerOabs}
                            optionStyle={optionStyle}
                            showFooter={false}
                            onGerar={() => iniciarGeracao()}
                            gerando={streaming}
                            geracaoBloqueada={bloqueioGeracaoSmSexo}
                            clienteSexoCadastro={sexoClienteSelecionado}
                            regrasResultado={regrasResultado}
                            onGerarMesmoAssim={() =>
                              iniciarGeracao({ ignorarAvisos: true })
                            }
                            onFocarCampoRegra={(campo) => {
                              const el = document.querySelector(
                                `[data-field="${campo}"]`,
                              )
                              if (el instanceof HTMLElement) {
                                el.scrollIntoView({
                                  behavior: 'smooth',
                                  block: 'center',
                                })
                                el.focus()
                              }
                            }}
                            progressoLabel={
                              progressStage === 'analisando'
                                ? 'Analisando dados…'
                                : progressStage === 'montando_pdf' || progressStage === 'persistindo'
                                  ? 'Montando PDF…'
                                  : 'Redigindo…'
                            }
                          />
                        )}
                      </div>
                    )}

                    {resultConcluido && selectedAgent?.key !== AGENT_SEGURO_DEFESO && (
                      <div className="mt-6">
                        <PeticaoEditorComPreview
                          text={result}
                          onChange={setResult}
                          fileName={docFileName}
                          onFileNameChange={setDocFileName}
                          estilo={estiloPeticao}
                          streaming={false}
                          editable
                          isLight={isLight}
                          adv={advPeticao}
                          corPeticao={corPeticao}
                          agentType={selectedAgent?.key || null}
                          clientId={selectedClient || null}
                          clientName={(formData.nome || '').trim() || null}
                          documentId={resultDocumentId}
                          onDocumentIdChange={setResultDocumentId}
                          alertaAmarelo={alertaProvasRurais}
                          formData={formData}
                          onFormDataChange={setFormData}
                        />
                      </div>
                    )}
                  </div>

                  {tab === 'form' && !resultConcluido && (
                    <div
                      className="flex-shrink-0 z-[6] space-y-0 border-t"
                      style={{
                        background: isLight ? 'var(--form-bg, #FBF7EE)' : 'var(--form-bg, #000)',
                        borderColor: isLight ? '#EDEDED' : 'rgba(255,255,255,0.06)',
                      }}
                    >
                      <AlertasConsistenciaPeca
                        alertas={alertasConsistencia}
                        isLight={isLight}
                        gerando={streaming}
                        mostrarGerarMesmoAssim={podeGerarMesmoAssimConsistencia}
                        onGerarMesmoAssim={() =>
                          iniciarGeracao({ ignorarAvisos: true })
                        }
                        onFocarCampo={focarCampoForm}
                        abrirSinal={alertasAbrirSinal}
                        fecharSinal={alertasFecharSinal}
                      />
                    <div className="peticao-form-footer" style={{ position: 'relative' }}>
                      {selectedAgent.key === 'salario-maternidade-rural' ? (
                        <div className="w-full mb-2">
                          <BarraPendenciasSm
                            formData={formData}
                            contexto={contexto}
                            observacoesCliente={observacoesCliente}
                            isLight={isLight}
                            onFocarCampo={focarCampoForm}
                          />
                        </div>
                      ) : null}
                      <button
                        type="button"
                        className="peticao-btn-secondary"
                        onClick={() => void salvarRascunhoPecaForm()}
                        disabled={streaming}
                      >
                        Salvar rascunho
                      </button>
                      <button
                        type="button"
                        className="peticao-btn-primary"
                        onClick={() => iniciarGeracao()}
                        disabled={streaming || bloqueioGeracaoSmSexo}
                        aria-disabled={streaming || bloqueioGeracaoSmSexo}
                        data-testid="sm-gerar-peticao"
                      >
                        {streaming ? 'Gerando…' : (
                          <>
                            <FileText size={16} strokeWidth={2} />
                            Gerar Petição
                          </>
                        )}
                      </button>
                    </div>
                    </div>
                  )}
                </div>

                {/* COLUNA PRÉVIA ~42% — altura total (flex-1 min-h-0) */}
                <div
                  className={`hidden min-[1200px]:flex flex-col min-h-0 self-stretch overflow-hidden p-4 pl-0 ${
                    modalPreviewCollapsed ? 'w-14 flex-none' : 'w-[42%] flex-none'
                  }`}
                >
                  <PetitionLivePreview
                    formData={formData}
                    adv={advPeticao}
                    streamingText={result}
                    streaming={streaming}
                    isLight={isLight}
                    estilo={estiloPeticao}
                    corPeticao={corPeticao}
                    agentType={selectedAgent?.key || null}
                    collapsed={modalPreviewCollapsed}
                    onToggleCollapse={() => setModalPreviewCollapsed(v => !v)}
                    className="flex-1 min-h-0 h-full"
                  />
                </div>
              </div>
              </>
              )}

            </div>
          </div>
        ) : null}
      </MarpleModalPortal>

      <ModalAlteracoesNaoSalvas estado={modalSaida} isLight={isLight} />
    </>
  )

  if (embedded) return corpo

  return (
    <PageContainer
      title={<PageTitle icon={FileText} accent="Petição" />}
      subtitle="Escolha o tipo de petição, preencha os dados e gere — cada modelo tem a ação principal à vista."
      primaryAction={
        <button
          type="button"
          data-tour="peticao-gerar"
          onClick={() => setShowCustomForm(true)}
          className="btn-gold flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold whitespace-nowrap"
        >
          <Plus size={16} /> Novo fluxo
        </button>
      }
    >
      {corpo}
    </PageContainer>
  )
}
