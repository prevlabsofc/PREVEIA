'use client'
import { useState, useEffect, useRef } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { motion, AnimatePresence } from 'framer-motion'
import { FileText, Loader2, Calculator, AlertCircle } from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { DownloadButtons } from '@/components/DownloadButtons'
import { ScrollFade } from '@/components/ScrollFade'
import { MarkdownMessage } from '@/components/MarkdownMessage'
import { digitosParaCentavos, formatarCentavosBRL } from '@/lib/formatar-moeda'
import { juntarEnderecoLegado } from '@/lib/formatar-endereco'
import { mascaraCPF } from '@/lib/validar-form-peticao'
import {
  agentTypeContratoHonorarios,
  PROCURACAO_AGENT_TYPE,
} from '@/lib/contrato-honorarios'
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
  escolherOabParaPeticao,
  type LawyerOab,
} from '@/lib/lawyer-oabs'
import { useFeedback } from '@/components/clientes/clientes-shared'
import FeedbackToast from '@/components/clientes/FeedbackToast'

const supabase = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)

type AbaContratos = 'contrato' | 'procuracao'

/**
 * Mesmo padrão de autofill usado em /analise-previdenciaria (`camposDoCliente`)
 * e /agentes (`selecionarCliente`): ao escolher um cliente já cadastrado, os
 * campos de qualificação do contrato são preenchidos a partir da tabela
 * `clients` — mas continuam 100% editáveis depois.
 *
 * Endereço usa `juntarEnderecoLegado` (rua/número/bairro) com fallback para o
 * campo legado `address` — ver migração 20260801_clients_endereco_estruturado.
 *
 * Estado civil vem de `clients.estado_civil` quando cadastrado.
 */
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

/** Textos de exemplo / placeholder que nunca devem ir para a IA. */
const TEXTOS_EXEMPLO_CONTEXTO = [
  'opcional — informação relevante',
  'opcional – informação relevante',
  'informação relevante sobre o caso',
  'descreva detalhes do caso',
]

function contextoLimpoParaIa(texto: string): string {
  const t = String(texto || '').trim()
  if (!t) return ''
  const lower = t.toLowerCase()
  if (TEXTOS_EXEMPLO_CONTEXTO.some((p) => lower === p || lower.startsWith(p))) return ''
  return t
}

export default function ContratosPage() {
  const [isLight, setIsLight] = useState(false)
  const [aba, setAba] = useState<AbaContratos>('contrato')
  const [clientes, setClientes] = useState<any[]>([])
  const [lawyer, setLawyer] = useState<any>(null)
  const [office, setOffice] = useState<any>(null)
  const [lawyerOabs, setLawyerOabs] = useState<LawyerOab[]>([])
  const [loading, setLoading] = useState(false)
  const [contrato, setContrato] = useState('')
  const [valorCausaDisplay, setValorCausaDisplay] = useState('')
  const valorCausaRef = useRef<HTMLInputElement>(null)
  const percentualRef = useRef<HTMLInputElement>(null)
  const [form, setForm] = useState({
    clienteId: '',
    clienteNome: '',
    clienteCPF: '',
    // Qualificação do cliente — autopreenchida ao selecionar um cadastro
    // existente (ver `camposQualificacaoCliente`), sempre editável.
    estadoCivil: '',
    profissao: '',
    endereco: '',
    cep: '',
    cidade: '',
    estado: '',
    tipoAcao: '',
    tipoHonorario: 'percentual',
    percentual: '',
    valorFixo: '',
    valorCausa: '',
    descricaoServico: '',
    prazo: '12',
    observacoes: '',
  })
  const [poderesIds, setPoderesIds] = useState<string[]>(() => poderesPadraoIds())
  const [autoPreenchido, setAutoPreenchido] = useState(false)
  // "Outro": se o valor inicial de tipoAcao (ex.: registro salvo antigo em texto livre)
  // não bater com nenhuma opção pré-definida, o dropdown já nasce em modo "Outro"
  // preservando o texto — nunca descarta um valor existente fora da lista.
  const [modoOutroAcao, setModoOutroAcao] = useState(
    () => !!form.tipoAcao && !TIPOS_ACAO.includes(form.tipoAcao)
  )
  const [tipoAcaoOutroTexto, setTipoAcaoOutroTexto] = useState(
    () => (form.tipoAcao && !TIPOS_ACAO.includes(form.tipoAcao)) ? form.tipoAcao : ''
  )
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
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      setLawyerId(user.id)
      const { data: l } = await supabase.from('lawyers').select('*').eq('id', user.id).single()
      setLawyer(l)
      const [{ data: cli }, { data: oabsRaw }, { data: membership }] = await Promise.all([
        supabase.from('clients').select('*').eq('lawyer_id', user.id).order('name'),
        supabase.from('lawyer_oabs').select('*').eq('lawyer_id', user.id).order('is_principal', { ascending: false }),
        supabase.from('office_members').select('office_id').eq('lawyer_id', user.id).maybeSingle(),
      ])
      setClientes(cli || [])
      setLawyerOabs((oabsRaw || []) as LawyerOab[])
      const officeId = membership?.office_id || l?.office_id
      if (officeId) {
        const { data: ofc } = await supabase.from('offices').select('*').eq('id', officeId).maybeSingle()
        setOffice(ofc)
      }
    }
    load()
  }, [])

  function enderecoEscritorioResolvido(): string {
    const fromOffice = formatarEnderecoEscritorio(office)
    if (fromOffice) return fromOffice
    const log = [
      lawyer?.endereco_logradouro,
      lawyer?.endereco_numero,
      lawyer?.endereco_bairro,
      [lawyer?.endereco_cidade || lawyer?.city || lawyer?.cidade, lawyer?.endereco_uf || lawyer?.state || lawyer?.estado]
        .filter(Boolean)
        .join('/'),
      lawyer?.endereco_cep,
    ]
      .filter((p) => String(p || '').trim())
      .join(' — ')
    return log
  }

  function dadosAdvogadoObrigatorios(): string[] {
    const faltando: string[] = []
    if (!(lawyer?.name || '').trim()) faltando.push('Nome do advogado (Meus dados)')
    if (!enderecoEscritorioResolvido()) faltando.push('Endereço do escritório (Institucional)')
    const cpfAdv = String(lawyer?.cpf || '').replace(/\D/g, '')
    if (cpfAdv.length !== 11) faltando.push('CPF do advogado (Meus dados)')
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
    // Edição manual de um campo de qualificação desfaz o aviso de autofill,
    // mesmo padrão usado em /analise-previdenciaria.
    if (CAMPOS_QUALIFICACAO.includes(k)) setAutoPreenchido(false)
    setForm(f => ({ ...f, [k]: v }))
  }

  // Máscara de moeda: os dígitos digitados/colados são sempre lidos como centavos
  // (padrão de apps bancários); o valor limpo em reais vai pro form, a exibição fica à parte.
  function handleValorCausaChange(e: React.ChangeEvent<HTMLInputElement>) {
    const centavos = digitosParaCentavos(e.target.value)
    if (!centavos) {
      setValorCausaDisplay('')
      set('valorCausa', '')
      return
    }
    setValorCausaDisplay(formatarCentavosBRL(centavos))
    set('valorCausa', (centavos / 100).toFixed(2))
  }

  useEffect(() => {
    const el = valorCausaRef.current
    if (el && document.activeElement === el) {
      const len = el.value.length
      el.setSelectionRange(len, len)
    }
  }, [valorCausaDisplay])

  function selecionarCliente(id: string) {
    const cli = clientes.find(c => c.id === id)
    if (!cli) return
    setForm(f => ({
      ...f,
      clienteId: id,
      clienteNome: cli.name,
      clienteCPF: cli.cpf || '',
      ...camposQualificacaoCliente(cli),
    }))
    setAutoPreenchido(true)
  }

  // `form.tipoAcao` continua sendo a mesma string simples usada pelo prompt de
  // geração de contrato — o dropdown só decide COMO ela é preenchida.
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

  function calcularHonorario() {
    if (form.tipoHonorario === 'percentual' && form.valorCausa) {
      const valor = parseFloat(form.valorCausa) * (parseFloat(form.percentual) / 100)
      return `R$ ${valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
    }
    if (form.tipoHonorario === 'fixo' && form.valorFixo) {
      return `R$ ${parseFloat(form.valorFixo).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
    }
    return null
  }

  async function gerarContrato() {
    setTentouGerar(true)
    if (!form.clienteNome) {
      mostrarFeedback('erro', 'Preencha: Nome do cliente')
      return
    }
    if (!(form.estadoCivil || '').trim()) {
      mostrarFeedback('erro', 'Preencha: Estado civil do cliente (cadastro ou campo abaixo)')
      return
    }
    const faltandoAdv = dadosAdvogadoObrigatorios()
    if (faltandoAdv.length) {
      mostrarFeedback('erro', `Antes de gerar, preencha: ${faltandoAdv.join('; ')}`)
      return
    }
    const erroTipoAcao = validarTipoAcao(form.tipoAcao)
    if (erroTipoAcao) {
      mostrarFeedback('erro', erroTipoAcao)
      return
    }
    if (form.tipoHonorario !== 'fixo' && !(form.percentual || '').trim()) {
      mostrarFeedback('erro', 'Preencha: Percentual de honorários')
      percentualRef.current?.focus()
      return
    }
    setLoading(true)
    setContrato('')

    const honorarioCalc = calcularHonorario()
    const hoje = new Date().toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })
    const oab = oabParaDocumento()
    const endEscritorio = enderecoEscritorioResolvido()
    const cpfAdvFmt = mascaraCPF(String(lawyer?.cpf || ''))
    const obsIa = contextoLimpoParaIa(form.observacoes)

    // REVISÃO JURÍDICA: Fernando
    // Honorários de sucumbência NÃO entram na base cobrada do cliente:
    // pertencem ao advogado e são pagos pela parte vencida (art. 23 EAOAB).
    const prompt = `Você é um advogado previdenciarista especializado. Gere um contrato de honorários advocatícios COMPLETO e FORMAL seguindo as normas do Estatuto da OAB e Código de Ética.

REGRAS OBRIGATÓRIAS:
- Use EXATAMENTE os dados abaixo — nunca invente nem use colchetes/placeholders ([NOME], [a preencher], etc.).
- Sem markdown de petição (##); use cláusulas numeradas (CLÁUSULA 1ª — …). Negrito (**) só se necessário em títulos curtos.
- Inclua cláusula expressa de que os honorários de SUCUMBÊNCIA pertencem ao(à) Advogado(a), são pagos pela parte vencida e NÃO integram a base de cálculo dos honorários contratuais cobrados do cliente (art. 23 do Estatuto da Advocacia — Lei 8.906/94).

DADOS DO CONTRATO:
- Advogado: ${lawyer.name}
- CPF do Advogado: ${cpfAdvFmt}
- OAB: ${oab.numero}/${oab.uf}
- Escritório: ${office?.nome || lawyer.office_name || lawyer.name}
- Endereço do escritório: ${endEscritorio}
- Email: ${lawyer?.email || office?.email_comercial || ''}
- Telefone: ${lawyer?.phone || office?.telefone || ''}
- Cliente: ${form.clienteNome}
- CPF do Cliente: ${form.clienteCPF || 'Não informado'}
- Estado Civil: ${form.estadoCivil}
- Profissão: ${form.profissao || 'Não informado'}
- Endereço: ${form.endereco || 'Não informado'}
- CEP: ${form.cep || 'Não informado'}
- Cidade: ${form.cidade || 'Não informado'}
- Estado: ${form.estado || 'Não informado'}
- Tipo de Ação: ${form.tipoAcao}
- Tipo de Honorário: ${form.tipoHonorario === 'percentual' ? `${form.percentual}% sobre o valor da condenação (excluída a sucumbência)` : form.tipoHonorario === 'misto' ? `Misto — fixo ${form.valorFixo} + ${form.percentual}% (excluída a sucumbência)` : `Valor fixo de ${form.valorFixo}`}
- Valor estimado dos honorários contratuais: ${honorarioCalc || 'A definir'}
- Prazo estimado: ${form.prazo} meses
- Descrição dos serviços: ${form.descricaoServico || 'Patrocínio da causa previdenciária acima indicada, incluindo elaboração de petição inicial, acompanhamento processual, recursos e atos necessários'}
- Data: ${hoje}
- Observações: ${obsIa || 'Nenhuma'}

Gere o contrato COMPLETO com:
1. QUALIFICAÇÃO DAS PARTES
2. OBJETO DO CONTRATO
3. DOS HONORÁRIOS ADVOCATÍCIOS (contratuais) + parágrafo de SUCUMBÊNCIA (advogado / parte vencida / fora da base do cliente)
4. DAS OBRIGAÇÕES DO ADVOGADO
5. DAS OBRIGAÇÕES DO CLIENTE
6. DA RESCISÃO
7. DAS DISPOSIÇÕES GERAIS
8. DO FORO
9. ASSINATURAS (com espaço para data e assinaturas)

O contrato deve ser formal, juridicamente correto e seguir as normas da OAB.`

    try {
      const res = await fetch('/api/ia-consultora', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: [{ role: 'user', content: prompt }] }),
      })
      if (!res.ok || !res.body) throw new Error()
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let acc = ''
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        acc += decoder.decode(value)
        setContrato(acc)
      }
      await salvarDocumentoGerado(acc, {
        agentType: agentTypeContratoHonorarios(form.tipoHonorario),
        title: `Contrato de Honorários — ${form.clienteNome}`,
        honorarioCalc,
      })
    } catch {
      setContrato('Erro ao gerar contrato. Tente novamente.')
    } finally {
      setLoading(false)
    }
  }

  /**
   * Persiste o documento gerado em `documents`. Sem isso o texto se perde ao
   * sair de /contratos. Falha ao salvar não apaga o texto já exibido.
   */
  async function salvarDocumentoGerado(
    texto: string,
    opts: {
      agentType: string
      title: string
      honorarioCalc?: string | null
      extraForm?: Record<string, unknown>
    },
  ) {
    if (!texto.trim() || texto.startsWith('Erro ao gerar')) return
    if (!lawyerId) {
      mostrarFeedback('erro', 'Documento gerado, mas não foi possível identificar o advogado logado para salvar.')
      return
    }
    setSalvandoContrato(true)
    try {
      const { error } = await supabase.from('documents').insert({
        lawyer_id: lawyerId,
        client_id: form.clienteId || null,
        client_name: form.clienteNome,
        agent_type: opts.agentType,
        title: opts.title,
        content: texto,
        form_data: {
          ...form,
          honorarioCalc: opts.honorarioCalc ?? null,
          origem: 'contratos',
          ...(opts.extraForm || {}),
        },
        status: 'generated',
      })
      if (error) {
        mostrarFeedback('erro', 'Documento gerado, mas houve um erro ao salvar no histórico do cliente.')
        return
      }
      mostrarFeedback('sucesso', 'Documento salvo no histórico do cliente.')
    } catch {
      mostrarFeedback('erro', 'Documento gerado, mas houve um erro ao salvar no histórico do cliente.')
    } finally {
      setSalvandoContrato(false)
    }
  }

  async function gerarProcuracao() {
    if (!form.clienteNome) {
      mostrarFeedback('erro', 'Preencha: Nome do cliente')
      return
    }
    if (!(form.estadoCivil || '').trim()) {
      mostrarFeedback('erro', 'Preencha: Estado civil do cliente (cadastro ou campo abaixo)')
      return
    }
    const faltandoAdv = dadosAdvogadoObrigatorios()
    if (faltandoAdv.length) {
      mostrarFeedback('erro', `Antes de gerar, preencha: ${faltandoAdv.join('; ')}`)
      return
    }
    if (poderesIds.length === 0) {
      mostrarFeedback('erro', 'Marque ao menos um poder especial.')
      return
    }
    setLoading(true)
    setContrato('')
    const hoje = new Date().toLocaleDateString('pt-BR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
    const rotulos = rotulosPoderes(poderesIds)
    const oab = oabParaDocumento()
    const endEscritorio = enderecoEscritorioResolvido()
    const cpfAdvFmt = mascaraCPF(String(lawyer?.cpf || ''))
    const obsIa = contextoLimpoParaIa(form.observacoes)
    const prompt = `Você é um advogado previdenciarista. Redija uma PROCURAÇÃO PARTICULAR AD JUDICIA ET EXTRA (instrumento PARTICULAR — NUNCA público / tabelionato).

REGRAS OBRIGATÓRIAS:
- Tipo: procuração PARTICULAR ad judicia et extra.
- PROIBIDO usar linguagem de instrumento público (ex.: "compareceu perante mim, tabelião", "lavro este instrumento público", "cartório", "tabelionato").
- Use EXATAMENTE os dados abaixo — nunca invente nem use colchetes/placeholders ([NOME COMPLETO DO ADVOGADO], [ENDEREÇO COMPLETO DO ESCRITÓRIO], etc.).
- Sem markdown de petição (##); texto contínuo forense. Negrito (**) só se necessário em títulos.

DADOS:
- Outorgado: ${lawyer.name}
- CPF do Outorgado: ${cpfAdvFmt}
- OAB: ${oab.numero}/${oab.uf}
- Escritório: ${office?.nome || lawyer.office_name || lawyer.name}
- Endereço do escritório: ${endEscritorio}
- Email: ${lawyer?.email || office?.email_comercial || ''}
- Telefone: ${lawyer?.phone || lawyer?.whatsapp || office?.telefone || ''}
- Outorgante: ${form.clienteNome}
- CPF: ${form.clienteCPF || 'Não informado'}
- Estado Civil: ${form.estadoCivil}
- Profissão: ${form.profissao || 'Não informado'}
- Endereço: ${form.endereco || 'Não informado'}
- CEP: ${form.cep || 'Não informado'}
- Cidade: ${form.cidade || 'Não informado'}
- Estado: ${form.estado || 'Não informado'}
- Tipo de ação/benefício (objeto): ${form.tipoAcao || 'previdenciário / INSS'}
- Poderes especiais (liste exatamente estes): ${rotulos.join('; ')}
- Data: ${hoje}
- Observações: ${obsIa || 'Nenhuma'}

Estrutura: título PROCURAÇÃO PARTICULAR AD JUDICIA ET EXTRA; qualificação do outorgante; qualificação do outorgado; outorga de poderes gerais ad judicia et extra; poderes especiais listados; representação perante o INSS; local, data e assinatura do outorgante (sem tabelião).`

    try {
      const res = await fetch('/api/ia-consultora', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: [{ role: 'user', content: prompt }] }),
      })
      if (!res.ok || !res.body) throw new Error()
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let acc = ''
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        acc += decoder.decode(value)
        setContrato(acc)
      }
      await salvarDocumentoGerado(acc, {
        agentType: PROCURACAO_AGENT_TYPE,
        title: `Procuração — ${form.clienteNome}`,
        extraForm: {
          poderes_especiais: poderesIds,
          poderes_especiais_rotulos: rotulos,
        },
      })
    } catch {
      setContrato('Erro ao gerar procuração. Tente novamente.')
    } finally {
      setLoading(false)
    }
  }

  const inputCls = "input-glass w-full px-4 text-sm"
  const erroTipoAcao = validarTipoAcao(form.tipoAcao)
  const exibirErroTipoAcao = tentouGerar || (modoOutroAcao && tipoAcaoOutroBorrado && tipoAcaoOutroTexto.trim() !== '')

  return (
    <div className="p-8 max-w-6xl mx-auto" style={{ background: isLight ? '#F8F8F8' : 'transparent' }}>
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-6">
        <h1 className="text-3xl font-black mb-1 flex items-center gap-2">
          <FileText size={28} color="#D4AF37"/>
          <span className="text-gradient-gold">Contratos</span>
        </h1>
        <p style={{ color: isLight ? '#5E5E5E' : '#9ca3af' }}>
          Contrato de honorários e procuração ad judicia et extra, personalizados com IA
        </p>
        <div className="flex gap-2 mt-4">
          {([
            { id: 'contrato' as const, label: 'Contrato de honorários' },
            { id: 'procuracao' as const, label: 'Procuração' },
          ]).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setAba(t.id)
                setContrato('')
              }}
              className="px-4 py-2 rounded-xl text-sm font-semibold transition-all"
              style={
                aba === t.id
                  ? { background: 'linear-gradient(135deg,#D4AF37,#F0D060)', color: '#000' }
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
      </motion.div>

      <div className="grid grid-cols-5 gap-6">
        {/* FORMULÁRIO */}
        <div className="col-span-2">
          <GlassCard intensity={0.4} style={{ padding: 24 }}>
            <h3 className="font-bold mb-4" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
              {aba === 'contrato' ? 'Dados do Contrato' : 'Dados da Procuração'}
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-gray-400 mb-1">Cliente</label>
                <select onChange={e => selecionarCliente(e.target.value)} className={inputCls} style={{ height: 44 }}>
                  <option value="" style={{ background: '#111' }}>Selecionar cliente...</option>
                  {clientes.map(c => <option key={c.id} value={c.id} style={{ background: '#111' }}>{c.name}</option>)}
                </select>
              </div>
              {!form.clienteId && (
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Ou digite o nome</label>
                  <input value={form.clienteNome} onChange={e => set('clienteNome', e.target.value)}
                    placeholder="Nome completo do cliente" className={inputCls} style={{ height: 44 }} spellCheck={true} />
                </div>
              )}

              {/* Qualificação do cliente — autopreenchida ao selecionar um
                  cadastro existente (mesmo padrão de /analise-previdenciaria),
                  sempre editável manualmente. */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Estado civil</label>
                  <input value={form.estadoCivil} onChange={e => set('estadoCivil', e.target.value)}
                    placeholder="Ex: Casado(a)" className={inputCls} style={{ height: 44 }} spellCheck={true} />
                </div>
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Profissão</label>
                  <input value={form.profissao} onChange={e => set('profissao', e.target.value)}
                    placeholder="Ex: Agricultor(a)" className={inputCls} style={{ height: 44 }} spellCheck={true} />
                </div>
              </div>
              <div>
                <label className="block text-xs text-gray-400 mb-1">Endereço (rua, número, bairro)</label>
                <input value={form.endereco} onChange={e => set('endereco', e.target.value)}
                  placeholder="Rua, número, bairro" className={inputCls} style={{ height: 44 }} spellCheck={true} />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-gray-400 mb-1">CEP</label>
                  <input value={form.cep} onChange={e => set('cep', e.target.value)}
                    placeholder="00000-000" className={inputCls} style={{ height: 44 }} spellCheck={true} />
                </div>
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Cidade</label>
                  <input value={form.cidade} onChange={e => set('cidade', e.target.value)}
                    placeholder="Cidade" className={inputCls} style={{ height: 44 }} spellCheck={true} />
                </div>
                <div>
                  <label className="block text-xs text-gray-400 mb-1">UF</label>
                  <input value={form.estado} onChange={e => set('estado', e.target.value.toUpperCase())} maxLength={2}
                    placeholder="MA" className={inputCls} style={{ height: 44 }} spellCheck={true} />
                </div>
              </div>
              {autoPreenchido && form.clienteId && (
                <p className="text-[11px] leading-snug" style={{ color: '#8a8a8a' }}>
                  Dados do cadastro de <span style={{ color: '#D4AF37' }}>{form.clienteNome}</span> preenchidos automaticamente — você pode editar qualquer campo.
                </p>
              )}

              <div>
                <label className="block text-xs text-gray-400 mb-1">Tipo de ação *</label>
                <select
                  value={modoOutroAcao ? OUTRO_TIPO_ACAO : form.tipoAcao}
                  onChange={e => selecionarTipoAcao(e.target.value)}
                  aria-invalid={exibirErroTipoAcao && !!erroTipoAcao}
                  aria-describedby={exibirErroTipoAcao && erroTipoAcao ? 'erro-tipo-acao' : undefined}
                  className={`${inputCls}${exibirErroTipoAcao && erroTipoAcao ? ' input-erro' : ''}`}
                  style={{ height: 44 }}
                >
                  <option value="" style={{ background: '#111' }}>Selecionar...</option>
                  {TIPOS_ACAO.map(t => (
                    <option key={t} value={t} style={{ background: '#111' }}>{t}</option>
                  ))}
                  <option value={OUTRO_TIPO_ACAO} style={{ background: '#111' }}>Outro</option>
                </select>
                {modoOutroAcao && (
                  <input
                    value={tipoAcaoOutroTexto}
                    onChange={e => digitarTipoAcaoOutro(e.target.value)}
                    onBlur={() => setTipoAcaoOutroBorrado(true)}
                    placeholder="Descreva o tipo de ação"
                    aria-invalid={exibirErroTipoAcao && !!erroTipoAcao}
                    aria-describedby={exibirErroTipoAcao && erroTipoAcao ? 'erro-tipo-acao' : undefined}
                    className={`${inputCls} mt-2${exibirErroTipoAcao && erroTipoAcao ? ' input-erro' : ''}`}
                    style={{ height: 44 }} spellCheck={true} />
                )}
                <AnimatePresence>
                  {exibirErroTipoAcao && erroTipoAcao && (
                    <motion.div id="erro-tipo-acao" role="alert"
                      initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
                      className="flex items-center gap-2 mt-2 px-3 py-2 rounded-xl overflow-hidden"
                      style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)' }}>
                      <AlertCircle size={14} color="#EF4444" className="flex-shrink-0"/>
                      <span style={{ color: '#EF4444', fontSize: 12 }}>{erroTipoAcao}</span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              {aba === 'contrato' && (
                <>
                  <div>
                    <label className="block text-xs text-gray-400 mb-1">Tipo de honorário</label>
                    <select value={form.tipoHonorario} onChange={e => set('tipoHonorario', e.target.value)} className={inputCls} style={{ height: 44 }}>
                      <option value="percentual" style={{ background: '#111' }}>Percentual sobre condenação</option>
                      <option value="fixo" style={{ background: '#111' }}>Valor fixo</option>
                      <option value="misto" style={{ background: '#111' }}>Misto (fixo + percentual)</option>
                    </select>
                  </div>
                  {form.tipoHonorario !== 'fixo' && (
                    <div>
                      <label className="block text-xs text-gray-400 mb-1">Percentual (%)</label>
                      <input
                        ref={percentualRef}
                        type="number"
                        value={form.percentual}
                        onChange={e => set('percentual', e.target.value)}
                        onFocus={e => e.currentTarget.select()}
                        placeholder="Ex.: 30"
                        className={inputCls}
                        style={{ height: 44 }}
                      />
                    </div>
                  )}
                  {form.tipoHonorario !== 'percentual' && (
                    <div>
                      <label className="block text-xs text-gray-400 mb-1">Valor fixo (R$)</label>
                      <input type="number" value={form.valorFixo} onChange={e => set('valorFixo', e.target.value)}
                        placeholder="Ex: 2000" className={inputCls} style={{ height: 44 }}/>
                    </div>
                  )}
                  <div>
                    <label className="block text-xs text-gray-400 mb-1">Valor estimado da causa</label>
                    <input ref={valorCausaRef} type="text" inputMode="numeric" value={valorCausaDisplay} onChange={handleValorCausaChange}
                      placeholder="R$ 0,00" className={inputCls} style={{ height: 44 }} spellCheck={true}/>
                  </div>
                  <div>
                    <label className="block text-xs text-gray-400 mb-1">Prazo estimado (meses)</label>
                    <input type="number" value={form.prazo} onChange={e => set('prazo', e.target.value)}
                      placeholder="Ex: 12" className={inputCls} style={{ height: 44 }}/>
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
                <label className="block text-xs text-gray-400 mb-1">Observações</label>
                <textarea value={form.observacoes} onChange={e => set('observacoes', e.target.value)}
                  placeholder={aba === 'contrato' ? 'Condições especiais, parcelamento, etc...' : 'Instruções extras para a procuração...'}
                  className={inputCls} style={{ height: 70, resize: 'none', paddingTop: 10 }} spellCheck={true} />
              </div>

              {aba === 'contrato' && calcularHonorario() && (
                <div className="p-3 rounded-xl" style={{ background: 'rgba(212,175,55,0.1)', border: '1px solid rgba(212,175,55,0.25)' }}>
                  <div className="flex items-center gap-2">
                    <Calculator size={14} color="#D4AF37"/>
                    <span className="text-xs text-gray-400">Honorários estimados:</span>
                    <span className="text-sm font-bold" style={{ color: '#D4AF37' }}>{calcularHonorario()}</span>
                  </div>
                </div>
              )}

              <button
                onClick={aba === 'contrato' ? gerarContrato : gerarProcuracao}
                disabled={
                  loading ||
                  !form.clienteNome ||
                  (aba === 'contrato' && !!erroTipoAcao) ||
                  (aba === 'procuracao' && poderesIds.length === 0)
                }
                className="btn-gold w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold"
              >
                {loading ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    {aba === 'contrato' ? 'Gerando contrato...' : 'Gerando procuração...'}
                  </>
                ) : (
                  <>
                    <FileText size={16} />
                    {aba === 'contrato' ? 'Gerar Contrato' : 'Gerar Procuração'}
                  </>
                )}
              </button>
            </div>
          </GlassCard>
        </div>

        {/* CONTRATO GERADO */}
        <div className="col-span-3">
          <GlassCard intensity={0.3} style={{ padding: 24, minHeight: 500 }}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold flex items-center gap-2" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
                {aba === 'contrato' ? 'Contrato gerado' : 'Procuração gerada'}
                {salvandoContrato && (
                  <span className="flex items-center gap-1 text-[11px] font-normal" style={{ color: '#888' }}>
                    <Loader2 size={11} className="animate-spin"/> Salvando no histórico...
                  </span>
                )}
              </h3>
              {contrato && (
                <DownloadButtons
                  text={contrato}
                  fileName={`${aba === 'contrato' ? 'contrato-honorarios' : 'procuracao'}-${form.clienteNome.replace(/\s/g, '-').toLowerCase()}`}
                />
              )}
            </div>

            {!contrato && !loading && (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <FileText size={40} color="#333" className="mx-auto mb-3"/>
                <p className="text-sm text-gray-500">
                  {aba === 'contrato'
                    ? 'Preencha os dados e gere o contrato'
                    : 'Preencha os dados e gere a procuração'}
                </p>
                <p className="text-xs text-gray-600 mt-1">
                  {aba === 'contrato'
                    ? 'O contrato seguirá as normas da OAB e do Código de Ética'
                    : 'Procuração ad judicia et extra com poderes especiais marcados'}
                </p>
              </div>
            )}

            {loading && !contrato && (
              <div className="flex items-center justify-center py-16">
                <div className="text-center">
                  <Loader2 size={32} className="animate-spin mx-auto mb-3" color="#D4AF37"/>
                  <p className="text-sm text-gray-400">
                    {aba === 'contrato'
                      ? 'Gerando contrato personalizado...'
                      : 'Gerando procuração personalizada...'}
                  </p>
                </div>
              </div>
            )}

            {contrato && (
              <ScrollFade className="pr-1" style={{ maxHeight: 520 }}>
                <div
                  className="text-sm leading-relaxed"
                  style={{
                    color: isLight ? '#1E1E1E' : '#ccc',
                    fontFamily: 'Georgia, "Times New Roman", serif',
                  }}
                >
                  <MarkdownMessage content={contrato} isLight={isLight} streaming={loading} />
                </div>
              </ScrollFade>
            )}
          </GlassCard>
        </div>
      </div>
      <FeedbackToast feedback={feedback} />
    </div>
  )
}
