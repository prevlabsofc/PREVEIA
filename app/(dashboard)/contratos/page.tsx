'use client'
import { useState, useEffect, useMemo, useCallback } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { motion, AnimatePresence } from 'framer-motion'
import { FileText, Loader2, AlertCircle, Scale } from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { DownloadButtons } from '@/components/DownloadButtons'
import { ScrollFade } from '@/components/ScrollFade'
import { MarkdownMessage } from '@/components/MarkdownMessage'
import { juntarEnderecoLegado } from '@/lib/formatar-endereco'
import {
  agentTypeContratoHonorarios,
  PROCURACAO_AGENT_TYPE,
} from '@/lib/contrato-honorarios'
import {
  gerarContratoPorModelo,
  gerarProcuracaoPorModelo,
  variaveisParaModeloPessoal,
  type DadosGeracaoContrato,
} from '@/lib/contratos/gerar-modelo'
import { limparInstrucaoIa } from '@/lib/contratos/instrucoes-ia'
import {
  TIPOS_ACAO_CONTRATO as TIPOS_ACAO,
  OUTRO_TIPO_ACAO,
  validarTipoAcaoContrato as validarTipoAcao,
} from '@/lib/contratos/tipos-acao'
import {
  PODERES_ESPECIAIS_PROCURACAO,
  poderesPadraoIds,
  rotulosPoderes,
} from '@/lib/contratos/poderes-procuracao'
import {
  honorariosFormInicial,
  honorariosParaMeta,
  percentuaisEscolhidos,
  validarHonorariosForm,
  type HonorariosFormState,
} from '@/lib/contratos/honorarios-form'
import { syncFinanceiroHonorariosContrato } from '@/lib/contratos/sync-financeiro-honorarios'
import type { OabTabela } from '@/lib/contratos/oab-tabelas'
import { HonorariosCampos } from '@/components/contratos/HonorariosCampos'
import { OabTabelaSeccional } from '@/components/contratos/OabTabelaSeccional'
import {
  escolherOabParaPeticao,
  type LawyerOab,
} from '@/lib/lawyer-oabs'
import { useFeedback } from '@/components/clientes/clientes-shared'
import FeedbackToast from '@/components/clientes/FeedbackToast'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageTitle } from '@/components/ui/PageTitle'
import { ClienteCombobox } from '@/components/clientes/ClienteCombobox'
import { TabTransition } from '@/components/motion/TabTransition'
import { FadeUp } from '@/components/motion/Stagger'
import { opcoesEstadoCivilComLegado } from '@/lib/validar-form-peticao'
import type { Database } from '@/lib/supabase/database.types'
import { usePeticaoGate } from '@/components/peticao/PeticaoGateProvider'

const supabase = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

type AbaContratos = 'contrato' | 'procuracao'

function camposQualificacaoCliente(client: any) {
  const enderecoEstruturado = juntarEnderecoLegado({
    rua: client.rua,
    numero: client.numero,
    bairro: client.bairro,
  })
  return {
    estadoCivil: client.estado_civil || '',
    profissao: client.profession || '',
    endereco: enderecoEstruturado || client.address || '',
    cep: client.cep || '',
    cidade: client.city || '',
    estado: client.state || '',
  }
}

function formatarEnderecoEscritorio(office: any): string {
  if (!office) return ''
  const partes = [
    [office.logradouro, office.numero].filter(Boolean).join(', '),
    office.complemento,
    office.bairro,
    [office.cidade, office.uf].filter(Boolean).join('/'),
    office.cep ? `CEP ${office.cep}` : '',
  ].filter((p) => String(p || '').trim())
  return partes.join(' — ')
}

const CAMPOS_QUALIFICACAO = ['estadoCivil', 'profissao', 'endereco', 'cep', 'cidade', 'estado']

type ModeloMini = { id: string; nome: string; titulo?: string | null; tipo?: string | null; categoria?: string | null }

export default function ContratosPage() {
  const { runWithPeticaoGate } = usePeticaoGate()
  const [isLight, setIsLight] = useState(false)
  const [aba, setAba] = useState<AbaContratos>('contrato')
  const [clientes, setClientes] = useState<any[]>([])
  const [lawyer, setLawyer] = useState<any>(null)
  const [acionarPersonalizacaoIa, setAcionarPersonalizacaoIa] = useState(false)
  const [office, setOffice] = useState<any>(null)
  const [lawyerOabs, setLawyerOabs] = useState<LawyerOab[]>([])
  const [loading, setLoading] = useState(false)
  const [textoContrato, setTextoContrato] = useState('')
  const [textoProcuracao, setTextoProcuracao] = useState('')
  const [form, setForm] = useState({
    clienteId: '',
    clienteNome: '',
    clienteCPF: '',
    estadoCivil: '',
    profissao: '',
    endereco: '',
    cep: '',
    cidade: '',
    estado: '',
    tipoAcao: '',
    instrucoesIa: '',
  })
  const [honorarios, setHonorarios] = useState<HonorariosFormState>(() =>
    honorariosFormInicial(''),
  )
  const [oabTabela, setOabTabela] = useState<OabTabela | null>(null)
  const [modelosContrato, setModelosContrato] = useState<ModeloMini[]>([])
  const [poderesIds, setPoderesIds] = useState<string[]>(() => poderesPadraoIds())
  const [autoPreenchido, setAutoPreenchido] = useState(false)
  const [modoOutroAcao, setModoOutroAcao] = useState(false)
  const [tipoAcaoOutroTexto, setTipoAcaoOutroTexto] = useState('')
  const [tipoAcaoOutroBorrado, setTipoAcaoOutroBorrado] = useState(false)
  const [tentouGerar, setTentouGerar] = useState(false)
  const [lawyerId, setLawyerId] = useState('')
  const [salvandoContrato, setSalvandoContrato] = useState(false)
  const [feedback, mostrarFeedback] = useFeedback()

  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) return
      setLawyerId(user.id)
      const { data: l } = await supabase.from('lawyers').select('*').eq('id', user.id).maybeSingle()
      setLawyer(l)
      const [{ data: cli }, { data: oabsRaw }, { data: membership }, { data: modelos }] =
        await Promise.all([
          supabase.from('clients').select('*').eq('lawyer_id', user.id).order('name'),
          supabase
            .from('lawyer_oabs')
            .select('*')
            .eq('lawyer_id', user.id)
            .order('is_principal', { ascending: false }),
          supabase
            .from('office_members')
            .select('office_id')
            .eq('lawyer_id', user.id)
            .maybeSingle(),
          supabase
            .from('modelos_pessoais')
            .select('id, nome, titulo, tipo, categoria')
            .eq('lawyer_id', user.id)
            .order('updated_at', { ascending: false })
            .limit(40),
        ])
      setClientes(cli || [])
      const oabs = (oabsRaw || []) as LawyerOab[]
      setLawyerOabs(oabs)
      const officeId = membership?.office_id || l?.office_id
      let ofc: Record<string, unknown> | null = null
      if (officeId) {
        const { data } = await supabase
          .from('offices')
          .select('*')
          .eq('id', officeId)
          .maybeSingle()
        ofc = (data as Record<string, unknown>) || null
        setOffice(ofc)
      }
      // Tabela OAB: UF do advogado (oab_uf / OAB principal) → estado → UF do escritório.
      // Sem UF conhecida, permanece "" (= "Selecionar UF...") — não defaultar MA.
      const oabPrincipal = oabs.find((o) => o.is_principal) || oabs[0]
      const ufPadrao = String(
        l?.oab_uf ||
          oabPrincipal?.uf ||
          l?.estado ||
          ofc?.uf ||
          '',
      )
        .trim()
        .toUpperCase()
      if (ufPadrao) {
        setHonorarios((h) => ({ ...h, oabUfTabela: h.oabUfTabela || ufPadrao }))
      }
      const lista = (modelos || []) as unknown as ModeloMini[]
      setModelosContrato(
        lista.filter((m) => {
          const t = `${m.tipo || ''} ${m.categoria || ''} ${m.nome || ''} ${m.titulo || ''}`.toLowerCase()
          return t.includes('contrato') || t.includes('honor')
        }),
      )
    }
    void load()
  }, [])

  function enderecoEscritorioResolvido(): string {
    const fromOffice = formatarEnderecoEscritorio(office)
    if (fromOffice) return fromOffice
    return [
      lawyer?.endereco_logradouro,
      lawyer?.endereco_numero,
      lawyer?.endereco_bairro,
      [
        lawyer?.endereco_cidade || lawyer?.city || lawyer?.cidade,
        lawyer?.endereco_uf || lawyer?.state || lawyer?.estado,
      ]
        .filter(Boolean)
        .join('/'),
      lawyer?.endereco_cep,
    ]
      .filter((p) => String(p || '').trim())
      .join(' — ')
  }

  // TODO-INTEGRACAO: OAB do advogado, se for indispensável no contrato, pedir só aqui
  // (no gerar), com aviso — não bloquear o dashboard nem o restante do app.
  function dadosAdvogadoObrigatorios(): string[] {
    const faltando: string[] = []
    if (!(lawyer?.name || '').trim()) faltando.push('Nome do advogado (Meus dados)')
    if (!enderecoEscritorioResolvido()) faltando.push('Endereço do escritório (Institucional)')
    const cpfAdv = String(lawyer?.cpf || '').replace(/\D/g, '')
    if (cpfAdv.length !== 11) faltando.push('CPF do advogado (Configurações)')
    const oab = oabParaDocumento()
    if (!oab.numero) faltando.push('OAB (Configurações)')
    if (!oab.uf) faltando.push('UF da OAB (Configurações)')
    return faltando
  }

  function oabParaDocumento(): { numero: string; uf: string } {
    const oab = escolherOabParaPeticao(
      lawyerOabs,
      form.estado,
      { oab_number: lawyer?.oab_number, oab_uf: lawyer?.oab_uf },
    )
    return {
      numero: oab?.numero || String(lawyer?.oab_number || '').trim(),
      uf: oab?.uf || String(lawyer?.oab_uf || '').trim().toUpperCase(),
    }
  }

  function set(k: string, v: string) {
    if (CAMPOS_QUALIFICACAO.includes(k)) setAutoPreenchido(false)
    setForm((f) => ({ ...f, [k]: v }))
  }

  async function selecionarCliente(
    id: string,
    preview?: {
      name?: string | null
      cpf?: string | null
      city?: string | null
      state?: string | null
    } | null,
  ) {
    if (!id) {
      setForm((f) => ({
        ...f,
        clienteId: '',
        clienteNome: '',
        clienteCPF: '',
      }))
      setAutoPreenchido(false)
      return
    }
    let cli = clientes.find((c) => c.id === id) as Record<string, unknown> | undefined
    if (!cli) {
      const { data } = await supabase.from('clients').select('*').eq('id', id).maybeSingle()
      cli = (data as Record<string, unknown> | null) || undefined
    }
    if (!cli) {
      setForm((f) => ({
        ...f,
        clienteId: id,
        clienteNome: preview?.name || '',
        clienteCPF: preview?.cpf || '',
        cidade: preview?.city || f.cidade,
        estado: preview?.state || f.estado,
      }))
      setAutoPreenchido(true)
      return
    }
    setForm((f) => ({
      ...f,
      clienteId: id,
      clienteNome: String(cli!.name || ''),
      clienteCPF: String(cli!.cpf || ''),
      ...camposQualificacaoCliente(cli),
    }))
    setAutoPreenchido(true)
  }

  function selecionarTipoAcao(valor: string) {
    if (valor === OUTRO_TIPO_ACAO) {
      setModoOutroAcao(true)
      set('tipoAcao', tipoAcaoOutroTexto)
    } else {
      setModoOutroAcao(false)
      set('tipoAcao', valor)
    }
  }

  function digitarTipoAcaoOutro(valor: string) {
    setTipoAcaoOutroTexto(valor)
    set('tipoAcao', valor)
  }

  function montarDadosGeracao(poderes?: string[]): DadosGeracaoContrato {
    const oab = oabParaDocumento()
    const valorFixoFmt =
      honorarios.valorFixo &&
      `R$ ${parseFloat(honorarios.valorFixo).toLocaleString('pt-BR', {
        minimumFractionDigits: 2,
      })}`
    const pctAtivo = honorarios.bases.find((b) => b.ativo && b.percentual)?.percentual
    return {
      nomeCliente: form.clienteNome,
      cpfCliente: form.clienteCPF || undefined,
      estadoCivil: form.estadoCivil,
      profissao: form.profissao,
      enderecoCliente: form.endereco,
      cidadeCliente: form.cidade,
      ufCliente: form.estado,
      cepCliente: form.cep,
      nomeAdvogado: String(lawyer?.name || ''),
      cpfAdvogado: String(lawyer?.cpf || ''),
      oabNumero: oab.numero,
      oabUf: oab.uf,
      nomeEscritorio: office?.nome || lawyer?.office_name || lawyer?.name || 'Escritório',
      enderecoEscritorio: enderecoEscritorioResolvido(),
      cidadeEscritorio: office?.cidade || lawyer?.endereco_cidade || lawyer?.city || form.cidade,
      ufEscritorio: office?.uf || lawyer?.endereco_uf || lawyer?.state || form.estado || oab.uf,
      tipoAcao: form.tipoAcao,
      descricaoServicos: honorarios.descricaoServico || undefined,
      tipoHonorario:
        honorarios.tipoHonorario === 'mesclado' ? 'mesclado' : honorarios.tipoHonorario,
      percentual: pctAtivo,
      valorFixo: valorFixoFmt || honorarios.valorFixo,
      prazo: honorarios.semPrazoEstimado ? undefined : honorarios.prazoMeses,
      comarca: form.cidade && form.estado ? `${form.cidade}/${form.estado}` : undefined,
      poderesIds: poderes || poderesIds,
      honorarios,
      oabTabelaAno: oabTabela?.ano ?? null,
      oabTabelaNome: oabTabela?.nome ?? null,
    }
  }

  const previaLive = useMemo(() => {
    if (aba !== 'contrato') return ''
    if (!(form.clienteNome || '').trim() && !(form.tipoAcao || '').trim()) return ''
    try {
      return gerarContratoPorModelo(montarDadosGeracao())
    } catch {
      return ''
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- prévia ao vivo dos campos relevantes
  }, [aba, form, honorarios, oabTabela, lawyer, office, lawyerOabs])

  const errosHonorarios = useMemo(
    () => new Set(validarHonorariosForm(honorarios).map((e) => e.campo)),
    [honorarios],
  )

  async function chamarApiPersonalizarDocumento(
    tipo: 'contrato' | 'procuracao',
    textoBase: string,
    instrucoes: string,
    onProgress?: (t: string) => void,
  ): Promise<string> {
    const res = await fetch('/api/personalizar-documento', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tipo, textoBase, instrucoes }),
    })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error || 'Falha ao personalizar com IA')
    const texto = String(data.texto || textoBase)
    onProgress?.(texto)
    return texto
  }

  function instrucoesEfetivas(forcarIa?: boolean): string {
    const limpa = limparInstrucaoIa(form.instrucoesIa)
    if (limpa) return limpa
    if (forcarIa || acionarPersonalizacaoIa) {
      return 'Revise a redação mantendo todos os dados e a estrutura jurídica, tornando o texto mais claro e fluido.'
    }
    return ''
  }

  function validarBaseComum(): boolean {
    if (!form.clienteNome) {
      mostrarFeedback('erro', 'Preencha: Nome do cliente')
      return false
    }
    if (!(form.estadoCivil || '').trim()) {
      mostrarFeedback('erro', 'Preencha: Estado civil do cliente (cadastro ou campo abaixo)')
      return false
    }
    const faltandoAdv = dadosAdvogadoObrigatorios()
    if (faltandoAdv.length) {
      mostrarFeedback('erro', 'Complete CPF e OAB em Configurações')
      void runWithPeticaoGate(async () => {
        /* abre modal de dados do advogado */
      })
      return false
    }
    return true
  }

  async function salvarDocumentoGerado(
    texto: string,
    opts: {
      agentType: string
      title: string
      extraForm?: Record<string, unknown>
    },
  ): Promise<string | null> {
    if (!texto.trim() || texto.startsWith('Erro ao gerar')) return null
    if (!lawyerId) {
      mostrarFeedback(
        'erro',
        'Documento gerado, mas não foi possível identificar o advogado logado para salvar.',
      )
      return null
    }
    setSalvandoContrato(true)
    try {
      const { data, error } = await supabase
        .from('documents')
        .insert({
          lawyer_id: lawyerId,
          client_id: form.clienteId || null,
          client_name: form.clienteNome,
          agent_type: opts.agentType,
          title: opts.title,
          content: texto,
          form_data: {
            ...form,
            honorarios: honorariosParaMeta(honorarios),
            origem: 'contratos',
            ...(opts.extraForm || {}),
          },
          status: 'generated',
        })
        .select('id')
        .single()
      if (error) {
        mostrarFeedback(
          'erro',
          'Documento gerado, mas houve um erro ao salvar no histórico do cliente.',
        )
        return null
      }
      mostrarFeedback('sucesso', 'Documento salvo em Documentos do cliente.')
      return data?.id || null
    } catch {
      mostrarFeedback(
        'erro',
        'Documento gerado, mas houve um erro ao salvar no histórico do cliente.',
      )
      return null
    } finally {
      setSalvandoContrato(false)
    }
  }

  async function gerarTextoContrato(opts?: { forcarIa?: boolean }): Promise<string | null> {
    setTentouGerar(true)
    if (!validarBaseComum()) return null
    const erroTipoAcao = validarTipoAcao(form.tipoAcao)
    if (erroTipoAcao) {
      mostrarFeedback('erro', erroTipoAcao)
      return null
    }
    const errosH = validarHonorariosForm(honorarios)
    if (errosH.length) {
      mostrarFeedback('erro', errosH[0].mensagem)
      return null
    }

    const instrucoes = instrucoesEfetivas(opts?.forcarIa)
    const usarIa = Boolean(instrucoes)
    let texto = gerarContratoPorModelo(montarDadosGeracao())

    // Modelo pessoal: preenche preview_clone com as variáveis do formulário.
    // O DOCX clonado continua disponível em Meus modelos / gerar do template.
    if (honorarios.usarModeloPessoal && honorarios.modeloPessoalId) {
      try {
        const { data: modelo } = await supabase
          .from('modelos_pessoais')
          .select('preview_clone, nome')
          .eq('id', honorarios.modeloPessoalId)
          .maybeSingle()
        const preview = String(modelo?.preview_clone || '').trim()
        if (preview) {
          const vars = variaveisParaModeloPessoal(montarDadosGeracao())
          let preenchido = preview
          for (const [k, v] of Object.entries(vars)) {
            preenchido = preenchido.replace(
              new RegExp(`\\{\\{\\s*${k}\\s*\\}\\}`, 'gi'),
              v || '',
            )
          }
          texto = preenchido
        }
      } catch {
        // mantém modelo Marple
      }
    }

    setTextoContrato(texto)
    if (usarIa) {
      texto = await chamarApiPersonalizarDocumento(
        'contrato',
        texto,
        instrucoes,
        setTextoContrato,
      )
    }
    return texto
  }

  async function gerarTextoProcuracao(opts?: {
    forcarIa?: boolean
  }): Promise<string | null> {
    if (!validarBaseComum()) return null
    if (!(form.tipoAcao || '').trim()) {
      const erroTipoAcao = validarTipoAcao(form.tipoAcao)
      if (erroTipoAcao) {
        mostrarFeedback('erro', erroTipoAcao || 'Informe o tipo de ação da procuração')
        return null
      }
    }
    if (poderesIds.length === 0) {
      mostrarFeedback('erro', 'Marque ao menos um poder especial.')
      return null
    }
    const instrucoes = instrucoesEfetivas(opts?.forcarIa)
    const usarIa = Boolean(instrucoes)
    let texto = gerarProcuracaoPorModelo(montarDadosGeracao(poderesIds))
    setTextoProcuracao(texto)
    if (usarIa) {
      texto = await chamarApiPersonalizarDocumento(
        'procuracao',
        texto,
        instrucoes,
        setTextoProcuracao,
      )
    }
    return texto
  }

  async function gerarContrato(opts?: { forcarIa?: boolean }) {
    if (!validarBaseComum()) return
    setLoading(true)
    try {
      const texto = await gerarTextoContrato(opts)
      if (!texto) return
      const docId = await salvarDocumentoGerado(texto, {
        agentType: agentTypeContratoHonorarios(honorarios.tipoHonorario),
        title: `Contrato de Honorários — ${form.clienteNome}`,
        extraForm: {
          geracao_modo: instrucoesEfetivas(opts?.forcarIa) ? 'ia_personalizada' : 'modelo',
          oab_tabela: oabTabela
            ? { uf: oabTabela.uf, ano: oabTabela.ano, nome: oabTabela.nome }
            : null,
        },
      })
      const sync = await syncFinanceiroHonorariosContrato({
        supabase,
        officeId: office?.id || lawyer?.office_id,
        clientId: form.clienteId || null,
        lawyerId,
        documentId: docId,
        honorarios,
        clienteNome: form.clienteNome,
      })
      if (sync.aviso) {
        console.warn('[financeiro]', sync.aviso)
      }
      void import('@/lib/analytics/client').then(({ trackEvent }) => {
        trackEvent('contrato_gerado', {
          origem: 'ui',
          modo: instrucoesEfetivas(opts?.forcarIa) ? 'ia_personalizada' : 'modelo',
        })
      })
    } catch {
      setTextoContrato('Erro ao gerar contrato. Tente novamente.')
    } finally {
      setLoading(false)
      setAcionarPersonalizacaoIa(false)
    }
  }

  async function gerarProcuracao(opts?: { forcarIa?: boolean }) {
    setTentouGerar(true)
    setLoading(true)
    try {
      const texto = await gerarTextoProcuracao(opts)
      if (!texto) return
      const rotulos = rotulosPoderes(poderesIds)
      await salvarDocumentoGerado(texto, {
        agentType: PROCURACAO_AGENT_TYPE,
        title: `Procuração — ${form.clienteNome}`,
        extraForm: {
          poderes_especiais: poderesIds,
          poderes_especiais_rotulos: rotulos,
          geracao_modo: instrucoesEfetivas(opts?.forcarIa) ? 'ia_personalizada' : 'modelo',
        },
      })
    } catch {
      setTextoProcuracao('Erro ao gerar procuração. Tente novamente.')
    } finally {
      setLoading(false)
      setAcionarPersonalizacaoIa(false)
    }
  }

  async function gerarContratoEProcuracao() {
    setTentouGerar(true)
    setLoading(true)
    try {
      const textoC = await gerarTextoContrato()
      if (!textoC) return
      const docId = await salvarDocumentoGerado(textoC, {
        agentType: agentTypeContratoHonorarios(honorarios.tipoHonorario),
        title: `Contrato de Honorários — ${form.clienteNome}`,
        extraForm: { geracao_modo: 'modelo', gerado_junto_procuracao: true },
      })
      await syncFinanceiroHonorariosContrato({
        supabase,
        officeId: office?.id || lawyer?.office_id,
        clientId: form.clienteId || null,
        lawyerId,
        documentId: docId,
        honorarios,
        clienteNome: form.clienteNome,
      })

      const textoP = await gerarTextoProcuracao()
      if (textoP) {
        await salvarDocumentoGerado(textoP, {
          agentType: PROCURACAO_AGENT_TYPE,
          title: `Procuração — ${form.clienteNome}`,
          extraForm: {
            poderes_especiais: poderesIds,
            geracao_modo: 'modelo',
            gerado_junto_contrato: true,
          },
        })
        mostrarFeedback('sucesso', 'Contrato e procuração gerados (arquivos separados).')
      }
      void import('@/lib/analytics/client').then(({ trackEvent }) => {
        trackEvent('contrato_gerado', { origem: 'ui', modo: 'modelo' })
      })
    } catch {
      mostrarFeedback('erro', 'Falha ao gerar contrato + procuração.')
    } finally {
      setLoading(false)
    }
  }

  const onTabelaChange = useCallback((t: OabTabela | null) => {
    setOabTabela(t)
  }, [])

  const inputCls = 'input-glass w-full px-4 text-sm'
  const erroTipoAcao = validarTipoAcao(form.tipoAcao)
  const exibirErroTipoAcao =
    tentouGerar || (modoOutroAcao && tipoAcaoOutroBorrado && tipoAcaoOutroTexto.trim() !== '')
  const textoAtivo = aba === 'contrato' ? textoContrato || previaLive : textoProcuracao
  const valorFixoNum = honorarios.valorFixo
    ? parseFloat(String(honorarios.valorFixo).replace(',', '.'))
    : null

  return (
    <PageContainer
      title={<PageTitle icon={FileText} accent="Contrato de Honorários" iconSize={28} />}
      subtitle="Contrato e Procuração são documentos independentes. Prévia ao vivo no contrato; DOCX/PDF nos downloads."
    >
      <FadeUp index={0}>
        <div className="flex gap-2 mb-4 flex-wrap">
          {(
            [
              { id: 'contrato' as const, label: 'Contrato de Honorários' },
              { id: 'procuracao' as const, label: 'Procuração' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setAba(t.id)}
              className="px-4 py-2 rounded-xl text-sm font-semibold transition-all"
              style={
                aba === t.id
                  ? {
                      background: 'var(--action-primary, #D4AF37)',
                      color: 'var(--action-primary-text, #1F1F1F)',
                    }
                  : {
                      background: isLight ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.06)',
                      color: isLight ? '#333' : '#ccc',
                    }
              }
            >
              {t.label}
            </button>
          ))}
        </div>
      </FadeUp>

      <TabTransition tabKey={aba} className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
        <div className="lg:col-span-2">
          <GlassCard intensity={0.4} style={{ padding: 24 }}>
            <h3 className="font-bold mb-4" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
              {aba === 'contrato' ? 'Dados do Contrato de Honorários' : 'Dados da Procuração'}
            </h3>
            <div className="space-y-3">
              <div>
                <label htmlFor="contrato-cliente" className="block text-xs text-gray-400 mb-1">Cliente</label>
                <ClienteCombobox
                  id="contrato-cliente"
                  value={form.clienteId || ''}
                  onChange={(id, cliente) => void selecionarCliente(id, cliente)}
                  isLight={isLight}
                  allowNone
                  noneLabel="Selecionar cliente..."
                  allowCreate
                  aria-label="Cliente"
                  style={{ height: 44 }}
                />
              </div>
              {!form.clienteId && (
                <div>
                  <label htmlFor="contrato-cliente-nome" className="block text-xs text-gray-400 mb-1">Ou digite o nome</label>
                  <input
                    id="contrato-cliente-nome"
                    name="clienteNome"
                    value={form.clienteNome}
                    onChange={(e) => set('clienteNome', e.target.value)}
                    placeholder="Nome completo do cliente"
                    className={`${inputCls}${tentouGerar && !form.clienteNome ? ' input-erro' : ''}`}
                    style={{ height: 44 }}
                    spellCheck={true}
                    autoComplete="name"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="contrato-estado-civil" className="block text-xs text-gray-400 mb-1">Estado civil</label>
                  <select
                    id="contrato-estado-civil"
                    name="estadoCivil"
                    value={form.estadoCivil}
                    onChange={(e) => set('estadoCivil', e.target.value)}
                    className={`${inputCls}${tentouGerar && !form.estadoCivil.trim() ? ' input-erro' : ''}`}
                    style={{ height: 44 }}
                  >
                    <option value="" style={{ background: '#111' }}>Selecionar...</option>
                    {opcoesEstadoCivilComLegado(form.estadoCivil).map((opt) => (
                      <option key={opt} value={opt} style={{ background: '#111' }}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Profissão</label>
                  <input
                    value={form.profissao}
                    onChange={(e) => set('profissao', e.target.value)}
                    placeholder="Ex: Agricultor(a)"
                    className={inputCls}
                    style={{ height: 44 }}
                    spellCheck={true}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-gray-400 mb-1">
                  Endereço (rua, número, bairro)
                </label>
                <input
                  value={form.endereco}
                  onChange={(e) => set('endereco', e.target.value)}
                  placeholder="Rua, número, bairro"
                  className={inputCls}
                  style={{ height: 44 }}
                  spellCheck={true}
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-gray-400 mb-1">CEP</label>
                  <input
                    value={form.cep}
                    onChange={(e) => set('cep', e.target.value)}
                    placeholder="00000-000"
                    className={inputCls}
                    style={{ height: 44 }}
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Cidade</label>
                  <input
                    value={form.cidade}
                    onChange={(e) => set('cidade', e.target.value)}
                    placeholder="Cidade"
                    className={inputCls}
                    style={{ height: 44 }}
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-400 mb-1">UF</label>
                  <input
                    value={form.estado}
                    onChange={(e) => set('estado', e.target.value.toUpperCase())}
                    maxLength={2}
                    placeholder="UF"
                    className={inputCls}
                    style={{ height: 44 }}
                  />
                </div>
              </div>
              {autoPreenchido && form.clienteId && (
                <p className="text-[11px] leading-snug" style={{ color: '#8a8a8a' }}>
                  Dados do cadastro de{' '}
                  <span style={{ color: '#D4AF37' }}>{form.clienteNome}</span> preenchidos
                  automaticamente — você pode editar qualquer campo.
                </p>
              )}

              <div>
                <label className="block text-xs text-gray-400 mb-1">Tipo de ação *</label>
                <select
                  value={modoOutroAcao ? OUTRO_TIPO_ACAO : form.tipoAcao}
                  onChange={(e) => selecionarTipoAcao(e.target.value)}
                  aria-invalid={exibirErroTipoAcao && !!erroTipoAcao}
                  className={`${inputCls}${exibirErroTipoAcao && erroTipoAcao ? ' input-erro' : ''}`}
                  style={{ height: 44 }}
                >
                  <option value="" style={{ background: '#111' }}>
                    Selecionar...
                  </option>
                  {TIPOS_ACAO.map((t) => (
                    <option key={t} value={t} style={{ background: '#111' }}>
                      {t}
                    </option>
                  ))}
                  <option value={OUTRO_TIPO_ACAO} style={{ background: '#111' }}>
                    Outro
                  </option>
                </select>
                {modoOutroAcao && (
                  <input
                    value={tipoAcaoOutroTexto}
                    onChange={(e) => digitarTipoAcaoOutro(e.target.value)}
                    onBlur={() => setTipoAcaoOutroBorrado(true)}
                    placeholder="Descreva o tipo de ação"
                    className={`${inputCls} mt-2${exibirErroTipoAcao && erroTipoAcao ? ' input-erro' : ''}`}
                    style={{ height: 44 }}
                  />
                )}
                <AnimatePresence>
                  {exibirErroTipoAcao && erroTipoAcao && (
                    <motion.div
                      role="alert"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="flex items-center gap-2 mt-2 px-3 py-2 rounded-xl overflow-hidden"
                      style={{
                        background: 'rgba(239,68,68,0.1)',
                        border: '1px solid rgba(239,68,68,0.25)',
                      }}
                    >
                      <AlertCircle size={14} color="#EF4444" className="flex-shrink-0" />
                      <span style={{ color: '#EF4444', fontSize: 12 }}>{erroTipoAcao}</span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {aba === 'contrato' && (
                <>
                  <OabTabelaSeccional
                    uf={honorarios.oabUfTabela}
                    onUfChange={(uf) =>
                      setHonorarios((h) => ({ ...h, oabUfTabela: uf }))
                    }
                    percentuaisEscolhidos={percentuaisEscolhidos(honorarios)}
                    valorFixo={valorFixoNum}
                    itemAplicado={honorarios.oabItemAplicado}
                    onItemAplicadoChange={(v) =>
                      setHonorarios((h) => ({ ...h, oabItemAplicado: v }))
                    }
                    onTabelaChange={onTabelaChange}
                    isLight={isLight}
                    tentouGerar={tentouGerar}
                    erro={errosHonorarios.has('oabUfTabela')}
                    inputCls={inputCls}
                  />

                  <HonorariosCampos
                    value={honorarios}
                    onChange={setHonorarios}
                    erros={errosHonorarios}
                    tentouGerar={tentouGerar}
                    isLight={isLight}
                    inputCls={inputCls}
                  />

                  <div
                    className="rounded-xl p-3 space-y-2"
                    style={{
                      border: isLight
                        ? '1px solid #E8E8E8'
                        : '1px solid rgba(255,255,255,0.08)',
                    }}
                  >
                    <label
                      className="flex items-center gap-2 text-xs cursor-pointer"
                      style={{ color: isLight ? '#333' : '#ccc' }}
                    >
                      <input
                        type="checkbox"
                        checked={honorarios.usarModeloPessoal}
                        onChange={() =>
                          setHonorarios((h) => ({
                            ...h,
                            usarModeloPessoal: !h.usarModeloPessoal,
                          }))
                        }
                      />
                      Usar meu modelo de contrato (Meus modelos — clonagem DOCX)
                    </label>
                    {honorarios.usarModeloPessoal && (
                      <select
                        value={honorarios.modeloPessoalId}
                        onChange={(e) =>
                          setHonorarios((h) => ({
                            ...h,
                            modeloPessoalId: e.target.value,
                          }))
                        }
                        className={inputCls}
                        style={{ height: 40 }}
                      >
                        <option value="" style={{ background: '#111' }}>
                          {modelosContrato.length
                            ? 'Selecionar modelo…'
                            : 'Nenhum modelo de contrato — usa padrão Marple'}
                        </option>
                        {modelosContrato.map((m) => (
                          <option key={m.id} value={m.id} style={{ background: '#111' }}>
                            {m.nome || m.titulo || m.id}
                          </option>
                        ))}
                      </select>
                    )}
                    <p className="text-[10px]" style={{ color: isLight ? '#888' : '#666' }}>
                      Sem modelo pessoal, usa o padrão do Marple. Com modelo, as variáveis do DOCX
                      são preenchidas com os dados do formulário.
                    </p>
                  </div>
                </>
              )}

              {aba === 'procuracao' && (
                <div>
                  <label className="block text-xs text-gray-400 mb-2">Poderes especiais</label>
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {PODERES_ESPECIAIS_PROCURACAO.map((p) => {
                      const checked = poderesIds.includes(p.id)
                      return (
                        <label
                          key={p.id}
                          className="flex items-start gap-2 text-xs cursor-pointer"
                          style={{ color: isLight ? '#333' : '#ccc' }}
                        >
                          <input
                            type="checkbox"
                            className="mt-0.5"
                            checked={checked}
                            onChange={() =>
                              setPoderesIds((ids) =>
                                checked ? ids.filter((x) => x !== p.id) : [...ids, p.id],
                              )
                            }
                          />
                          <span>{p.label}</span>
                        </label>
                      )
                    })}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs text-gray-400 mb-1">
                  Instruções para a IA <span className="opacity-60">(opcional)</span>
                </label>
                <textarea
                  value={form.instrucoesIa}
                  onChange={(e) => set('instrucoesIa', e.target.value)}
                  placeholder="Deixe vazio para gerar pelo modelo. Preencha só se quiser personalizar com IA…"
                  className={inputCls}
                  style={{ height: 70, resize: 'none', paddingTop: 10 }}
                />
              </div>

              <button
                type="button"
                onClick={() =>
                  void runWithPeticaoGate(async () => {
                    if (aba === 'contrato') await gerarContrato()
                    else await gerarProcuracao()
                  })
                }
                disabled={loading || !form.clienteNome}
                className="btn-gold w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold"
              >
                {loading ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Gerando…
                  </>
                ) : (
                  <>
                    <FileText size={16} />
                    {aba === 'contrato'
                      ? 'Gerar Contrato de Honorários'
                      : 'Gerar Procuração'}
                  </>
                )}
              </button>

              {aba === 'contrato' && (
                <button
                  type="button"
                  disabled={loading || !form.clienteNome || poderesIds.length === 0}
                  onClick={() =>
                    void runWithPeticaoGate(async () => {
                      await gerarContratoEProcuracao()
                    })
                  }
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold"
                  style={{
                    border: '1px solid rgba(212,175,55,0.45)',
                    color: '#D4AF37',
                    background: 'rgba(212,175,55,0.08)',
                  }}
                >
                  Gerar contrato + procuração
                </button>
              )}

              <button
                type="button"
                disabled={loading || !form.clienteNome}
                onClick={() => {
                  setAcionarPersonalizacaoIa(true)
                  void runWithPeticaoGate(async () => {
                    if (aba === 'contrato') await gerarContrato({ forcarIa: true })
                    else await gerarProcuracao({ forcarIa: true })
                  })
                }}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-medium"
                style={{
                  border: '1px solid rgba(212,175,55,0.35)',
                  color: '#D4AF37',
                  background: 'transparent',
                }}
              >
                Personalizar com IA
              </button>
            </div>
          </GlassCard>
        </div>

        <div
          className="lg:col-span-3 lg:sticky self-start"
          style={{ top: 'var(--marple-header-offset, calc(4.5rem + env(safe-area-inset-top, 0px)))' }}
        >
          <GlassCard
            intensity={0.3}
            style={{
              padding: 24,
              minHeight: 500,
              maxHeight: 'calc(100vh - 8rem)',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div className="flex items-center justify-between mb-4 flex-shrink-0 gap-2 flex-wrap">
              <h3
                className="font-bold flex items-center gap-2"
                style={{ color: isLight ? '#1E1E1E' : '#fff' }}
              >
                {aba === 'contrato'
                  ? textoContrato
                    ? 'Contrato de Honorários'
                    : 'Prévia ao vivo'
                  : 'Procuração'}
                {salvandoContrato && (
                  <span
                    className="flex items-center gap-1 text-[11px] font-normal"
                    style={{ color: '#888' }}
                  >
                    <Loader2 size={11} className="animate-spin" /> Salvando…
                  </span>
                )}
              </h3>
              {(textoContrato || textoProcuracao) && (
                <div className="flex gap-2 flex-wrap">
                  {textoContrato && (
                    <DownloadButtons
                      text={textoContrato}
                      fileName={`contrato-honorarios-${form.clienteNome.replace(/\s/g, '-').toLowerCase() || 'cliente'}`}
                      previewFirst={false}
                    />
                  )}
                  {textoProcuracao && aba === 'procuracao' && (
                    <DownloadButtons
                      text={textoProcuracao}
                      fileName={`procuracao-${form.clienteNome.replace(/\s/g, '-').toLowerCase() || 'cliente'}`}
                      previewFirst={false}
                    />
                  )}
                </div>
              )}
            </div>

            {aba === 'contrato' && dadosAdvogadoObrigatorios().length > 0 && (form.clienteNome || form.tipoAcao) ? (
              <div
                className="mb-3 p-3 rounded-xl text-sm flex-shrink-0"
                style={{
                  background: 'rgba(245,158,11,0.12)',
                  border: '1px solid rgba(245,158,11,0.35)',
                  color: isLight ? '#92400E' : '#FBBF24',
                }}
              >
                Complete CPF e OAB em Configurações — a prévia não mostra marcadores crus, e a geração fica bloqueada até preencher.
              </div>
            ) : null}

            {!textoAtivo && !loading && (
              <div className="flex flex-col items-center justify-center py-16 text-center flex-1">
                <FileText size={40} color="#333" className="mx-auto mb-3" />
                <p className="text-sm text-gray-500">
                  {aba === 'contrato'
                    ? 'Preencha os dados — a prévia atualiza ao vivo'
                    : 'Preencha os dados e gere a procuração'}
                </p>
              </div>
            )}

            {loading && !textoAtivo && (
              <div className="flex items-center justify-center py-16 flex-1">
                <Loader2 size={32} className="animate-spin" color="#D4AF37" />
              </div>
            )}

            {textoAtivo && (
              <ScrollFade
                className="pr-1 flex-1 min-h-0"
                style={{ maxHeight: 'calc(100vh - 14rem)' }}
              >
                <div
                  className="text-sm leading-relaxed"
                  style={{
                    color: isLight ? '#1E1E1E' : '#ccc',
                    fontFamily: 'Georgia, "Times New Roman", serif',
                    opacity: aba === 'contrato' && !textoContrato ? 0.75 : 1,
                  }}
                >
                  <MarkdownMessage
                    content={textoAtivo}
                    isLight={isLight}
                    streaming={loading}
                  />
                </div>
              </ScrollFade>
            )}
          </GlassCard>
        </div>
      </TabTransition>
      <FeedbackToast feedback={feedback} />
    </PageContainer>
  )
}
