'use client'
import { useEffect, useRef, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useEscapeKey } from '@/lib/use-escape-key'
import { createBrowserClient } from '@supabase/ssr'
import { motion } from 'framer-motion'
import { Phone, Mail, MapPin, FileText, Archive, Edit2, Save, X, Bot, Clock, Plus, Eye, Briefcase, User, Scale, Handshake, Users } from 'lucide-react'
import { MarpleLogoIcon } from '@/components/brand/MarpleLogoIcon'
import Link from 'next/link'
import { GlassCard } from '@/components/GlassCard'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageTitle } from '@/components/ui/PageTitle'
import HistoricoAprovacoesCliente from '@/components/clientes/HistoricoAprovacoesCliente'
import EtapaFunilCliente from '@/components/clientes/EtapaFunilCliente'
import { ResumoDocumentosCliente } from '@/components/clientes/ResumoDocumentosCliente'
import LinkAceiteCliente from '@/components/clientes/LinkAceiteCliente'
import LinkPortalCliente from '@/components/clientes/LinkPortalCliente'
import WhatsAppConsentimento from '@/components/clientes/WhatsAppConsentimento'
import { ApagarDadosCliente } from '@/components/clientes/ApagarDadosCliente'
import { ExportarDadosCliente } from '@/components/clientes/ExportarDadosCliente'
import { ClienteExemploBadge } from '@/components/feedback/ClienteExemploBadge'
import { BadgeQualidadePendente } from '@/components/clientes/ValidacaoQualidadeImagem'
import { PastasDocumentos } from '@/components/documentos/PastasDocumentos'
import { ExtracaoPdfDocumento } from '@/components/documentos/ExtracaoPdfDocumento'
import { DownloadButtons } from '@/components/DownloadButtons'
import { EXTRACAO_PDF_AGENT_TYPE } from '@/lib/extracao-documento-pdf'
import { rotuloStatusFinal, isClienteArquivado } from '@/lib/client-archive'
import {
  CLIENTS_SELECT_EN,
  CLIENTS_SELECT_PT,
  normalizeCliente,
  updateArquivadoPayload,
} from '@/lib/clients-schema'
import { CHECKLIST_ANEXO_AGENT_TYPE, type DocChecklist } from '@/lib/checklist-inss'
import { carregarMembrosEscritorio, carregarNomesForaDaEquipe, type MembroEquipe } from '@/lib/equipe'
import { PainelCrmCliente } from '@/components/clientes/PainelCrmCliente'
import { ObservacoesHistoricoCliente } from '@/components/clientes/ObservacoesHistoricoCliente'
import { ObservacoesRelevantesCliente } from '@/components/clientes/ObservacoesRelevantesCliente'
import { SobreOCasoCliente } from '@/components/clientes/SobreOCasoCliente'
import { RelatorioPessoalCliente } from '@/components/clientes/RelatorioPessoalCliente'
import { DadosContratoCliente } from '@/components/clientes/DadosContratoCliente'
import { opcoesEstadoCivilComLegado } from '@/lib/validar-form-peticao'
import { ProximoPassoCliente } from '@/components/clientes/ProximoPassoCliente'
import {
  ehContratoDocumento,
  ehProcuracaoDocumento,
  rotuloTipoDocumentoEscritorio,
} from '@/lib/contrato-honorarios'
import { usePeticaoGate } from '@/components/peticao/PeticaoGateProvider'
import { useFeedback } from '@/components/clientes/clientes-shared'
import FeedbackToast from '@/components/clientes/FeedbackToast'
import type { ProcessoParaPasta } from '@/lib/documentos-pastas'
import { UFS_BRASIL } from '@/lib/estados-brasil'
import { juntarEnderecoLegado, mascaraCEP } from '@/lib/formatar-endereco'
import {
  formatarCepDocumento,
  formatarTelefoneDocumento,
  mascaraTelefone,
} from '@/lib/mascaras-documento'
import { useCepAutofill } from '@/hooks/useCepAutofill'
import { avisoNomeSexoIncompativel } from '@/lib/aviso-nome-sexo'
import { formatarNome } from '@/lib/texto'
import { flexionarAtividadeTimeline } from '@/lib/peticao-sm-rural'
import { GerarDocumentoModelo } from '@/components/modelos/GerarDocumentoModelo'
import type { TipoModeloDocumento } from '@/lib/modelos'
import { MoverClienteEscritorio } from '@/components/clientes/MoverClienteEscritorio'
import { OfficeBadge } from '@/components/office/OfficeBadge'
import { useOfficeScope } from '@/components/office/OfficeProvider'
import { rotuloEscritorio } from '@/lib/office-scope'
import { carregarPermissoesUsuario, usuarioPode } from '@/lib/permissions/office-roles'
import type { Database } from '@/lib/supabase/database.types'
import { asDbPatch } from '@/lib/supabase/as-db-patch'

const supabase = createBrowserClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)

/** Metadados para a checklist — sem `content` (texto integral da peça). */
function metaDocs(rows: any[]): DocChecklist[] {
  return (rows || []).map((d) => ({
    title: d.title,
    type: d.agent_type ?? d.type,
    agent_type: d.agent_type,
    form_data: d.form_data,
    file_name: d.form_data?.file_name ?? null,
    // Coluna documents.qualidade_pendente não existe — só form_data.
    qualidade_pendente: Boolean(d.form_data?.qualidade_pendente),
  }))
}

export default function ClienteDetalhesPage() {
  const params = useParams()
  const id = String(params?.id ?? '')
  const router = useRouter()
  const { runWithPeticaoGate } = usePeticaoGate()
  const { accessible } = useOfficeScope()
  const [client, setClient] = useState<any>(null)
  const [docs, setDocs] = useState<any[]>([])
  const [processos, setProcessos] = useState<ProcessoParaPasta[]>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState<any>({})
  const { loading: cepLoading, erro: cepErro } = useCepAutofill({
    cep: String(form.cep || ''),
    logradouroAtual: String(form.rua || ''),
    bairroAtual: String(form.bairro || ''),
    enabled: editing,
    onApply: (end) => {
      setForm((f: Record<string, unknown>) => ({
        ...f,
        cep: end.cep,
        rua: end.logradouro,
        bairro: end.bairro,
        city: end.cidade,
        state: end.uf,
      }))
    },
  })
  const [isLight, setIsLight] = useState(false)
  const [podeMover, setPodeMover] = useState(false)
  const [showAddPeticao, setShowAddPeticao] = useState(false)
  const [novaPeticao, setNovaPeticao] = useState({ titulo: '', conteudo: '', created_at: '' })
  const [salvandoPeticao, setSalvandoPeticao] = useState(false)
  const [contratoAberto, setContratoAberto] = useState<any>(null)
  const [contratoConteudo, setContratoConteudo] = useState('')
  const [carregandoContrato, setCarregandoContrato] = useState(false)
  const [editandoContrato, setEditandoContrato] = useState(false)
  const [salvandoContrato, setSalvandoContrato] = useState(false)
  const [feedback, mostrarFeedback] = useFeedback()
  const [membros, setMembros] = useState<MembroEquipe[]>([])
  const [nomesExtras, setNomesExtras] = useState<Record<string, string>>({})
  const [gerarModeloTipo, setGerarModeloTipo] = useState<TipoModeloDocumento | null>(null)
  const docsSectionRef = useRef<HTMLDivElement>(null)
  const peticoesSectionRef = useRef<HTMLDivElement>(null)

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
      if (!user || !id) return
      const membrosLista = await carregarMembrosEscritorio(supabase, user.id)
      const memberIds = membrosLista.map((m) => m.id)
      setMembros(membrosLista)

      let c: Record<string, any> | null = null
      for (const cols of [`${CLIENTS_SELECT_PT}, office_id`, `${CLIENTS_SELECT_EN}, office_id`, '*'] as const) {
        const { data, error } = await supabase
          .from('clients')
          .select(cols as string)
          .eq('id', id)
          .maybeSingle()
        if (!error && data) {
          c = normalizeCliente(data as unknown as Record<string, unknown>)
          c.office_id = (data as { office_id?: string | null }).office_id ?? null
          break
        }
        if (error) console.error('[clientes/id] select:', cols, error.message)
      }
      if (c) {
        const perms = await carregarPermissoesUsuario(
          supabase,
          user.id,
          (c.office_id as string | null) || null,
        )
        setPodeMover(
          usuarioPode(perms, 'move_clients') ||
            usuarioPode(perms, 'view_all_clients') ||
            perms.isDono ||
            (!c.office_id && c.lawyer_id === user.id),
        )
      }
      if (c?.assigned_lawyer_id && !membrosLista.some((m) => m.id === c!.assigned_lawyer_id)) {
        const extras = await carregarNomesForaDaEquipe(supabase, [c.assigned_lawyer_id])
        setNomesExtras(extras)
      } else {
        setNomesExtras({})
      }

      // Só metadados: bastam para matching da checklist e não carregam o texto da peça.
      let d: any[] = []
      let procs: any[] = []
      try {
        const docsRes = await supabase
          .from('documents')
          .select('id, title, agent_type, form_data, status, created_at, client_id, client_name')
          .in('lawyer_id', memberIds)
          .order('created_at', { ascending: false })
        d = (docsRes.data as any[]) || []
      } catch (err) {
        console.error('[clientes/id] documents:', err)
        d = []
      }
      try {
        const procsRes = await supabase
          .from('processos')
          .select('id, numero, tribunal, cliente_id')
          .eq('cliente_id', id)
          .in('lawyer_id', memberIds)
        procs = (procsRes.data as any[]) || []
      } catch (err) {
        console.error('[clientes/id] processos:', err)
        procs = []
      }
      const clientDocs = d.filter((doc: any) => doc.client_id === id || doc.client_name === c?.name)
      setClient(c)
      setForm(c || {})
      setDocs(clientDocs)
      setProcessos((procs as ProcessoParaPasta[]) || [])
      setLoading(false)
    }
    if (id) load()
  }, [id])

  async function salvar() {
    setSaving(true)
    const payload: Record<string, unknown> = {
      name: form.name,
      cpf: form.cpf,
      rg: form.rg || null,
      birth_date: form.birth_date || null,
      data_nascimento: form.data_nascimento || form.birth_date || null,
      estado_civil: form.estado_civil || null,
      nacionalidade: form.nacionalidade || null,
      rg_orgao_emissor: form.rg_orgao_emissor || null,
      rg_uf: form.rg_uf || null,
      complemento: form.complemento || null,
      sabe_assinar: form.sabe_assinar ?? null,
      rogado_nome: form.rogado_nome || null,
      rogado_cpf: form.rogado_cpf || null,
      rogado_rg: form.rogado_rg || null,
      representante_nome: form.representante_nome || null,
      representante_cpf: form.representante_cpf || null,
      representante_rg: form.representante_rg || null,
      representante_estado_civil: form.representante_estado_civil || null,
      representante_profissao: form.representante_profissao || null,
      representante_qualidade: form.representante_qualidade || null,
      curatela: form.curatela ?? null,
      phone: form.phone,
      whatsapp: form.whatsapp,
      email: form.email,
      profession: form.profession,
      zone: form.zone,
      sexo: form.sexo || null,
      cep: form.cep,
      rua: form.rua || null,
      numero: form.numero || null,
      bairro: form.bairro || null,
      address: juntarEnderecoLegado(form) || form.address || '',
      city: form.city,
      state: form.state,
      notes: form.notes,
    }
    const { error } = await supabase.from('clients').update(asDbPatch<'clients'>(payload)).eq('id', id)
    if (error) {
      if (/rua|numero|bairro|sexo|data_nascimento|estado_civil|sabe_assinar|rogado|representante|curatela|nacionalidade|complemento|rg_/i.test(error.message)) {
        const retryPayload: Record<string, unknown> = { ...payload }
        if (/rua|numero|bairro/i.test(error.message)) {
          delete retryPayload.rua
          delete retryPayload.numero
          delete retryPayload.bairro
        }
        if (/sexo/i.test(error.message)) delete retryPayload.sexo
        for (const k of [
          'data_nascimento',
          'estado_civil',
          'nacionalidade',
          'rg_orgao_emissor',
          'rg_uf',
          'complemento',
          'sabe_assinar',
          'rogado_nome',
          'rogado_cpf',
          'rogado_rg',
          'representante_nome',
          'representante_cpf',
          'representante_rg',
          'representante_estado_civil',
          'representante_profissao',
          'representante_qualidade',
          'curatela',
        ]) {
          if (new RegExp(k, 'i').test(error.message)) delete retryPayload[k]
        }
        const retry = await supabase.from('clients').update(asDbPatch<'clients'>(retryPayload)).eq('id', id)
        if (retry.error) {
          console.error('[clientes/id] salvar:', retry.error.message)
          mostrarFeedback('erro', `Erro ao salvar: ${retry.error.message}`)
          setSaving(false)
          return
        }
      } else {
        console.error('[clientes/id] salvar:', error.message)
        mostrarFeedback('erro', `Erro ao salvar: ${error.message}`)
        setSaving(false)
        return
      }
    }
    // Recarrega do banco para garantir persistência (rua/bairro etc.)
    let refreshed: Record<string, any> | null = null
    for (const cols of [CLIENTS_SELECT_PT, CLIENTS_SELECT_EN, '*'] as const) {
      const { data, error: selErr } = await supabase
        .from('clients')
        .select(cols as string)
        .eq('id', id)
        .maybeSingle()
      if (!selErr && data) {
        refreshed = normalizeCliente(data as unknown as Record<string, unknown>)
        break
      }
    }
    const next = refreshed || { ...client, ...payload, address: payload.address }
    setClient(next)
    setForm(next)
    setEditing(false)
    setSaving(false)
    mostrarFeedback('sucesso', 'Dados do cliente salvos com sucesso.')
  }

  async function arquivar() {
    const agoraArquivado = !isClienteArquivado(client)
    const { error } = await supabase
      .from('clients')
      .update(updateArquivadoPayload(agoraArquivado))
      .eq('id', id)
    if (error) {
      console.error('[clientes/id] arquivar:', error.message)
      return
    }
    setClient({
      ...client,
      arquivado: agoraArquivado,
      status: agoraArquivado ? 'archived' : 'active',
    })
  }

  function gerarPeticao() {
    const params = new URLSearchParams({
      clienteId: id,
      clienteNome: client?.name || '',
      clienteCPF: client?.cpf || '',
    })
    void runWithPeticaoGate(() => {
      router.push(`/agentes?${params.toString()}`)
    })
  }

  async function adicionarPeticaoManual() {
    if (!novaPeticao.titulo || !novaPeticao.conteudo) return
    setSalvandoPeticao(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    await supabase.from('documents').insert({
      lawyer_id: user.id,
      client_id: id,
      client_name: client?.name,
      agent_type: 'manual',
      title: novaPeticao.titulo,
      content: novaPeticao.conteudo,
      status: 'generated',
      created_at: novaPeticao.created_at ? new Date(novaPeticao.created_at).toISOString() : new Date().toISOString(),
    })
    setShowAddPeticao(false)
    setNovaPeticao({ titulo: '', conteudo: '', created_at: '' })
    setSalvandoPeticao(false)
    const membros = await carregarMembrosEscritorio(supabase, user.id)
    const memberIds = membros.map((m) => m.id)
    const { data: d } = await supabase
      .from('documents')
      .select('id, title, agent_type, form_data, status, created_at, client_id, client_name')
      .in('lawyer_id', memberIds)
      .order('created_at', { ascending: false })
    const clientDocs = (d || []).filter((doc: any) => doc.client_id === id || doc.client_name === client?.name)
    setDocs(clientDocs)
  }

  /**
   * O texto integral do contrato não vem na consulta de listagem (só metadados,
   * ver `metaDocs`) — busca sob demanda ao abrir, no mesmo padrão de
   * ExtracaoPdfDocumento para não pesar a carga inicial da ficha.
   */
  async function abrirContrato(doc: any) {
    setContratoAberto(doc)
    setEditandoContrato(false)
    setCarregandoContrato(true)
    const { data, error } = await supabase.from('documents').select('content').eq('id', doc.id).single()
    setContratoConteudo(error ? '' : (data?.content || ''))
    setCarregandoContrato(false)
  }

  function fecharContrato() {
    setContratoAberto(null)
    setContratoConteudo('')
    setEditandoContrato(false)
  }

  useEscapeKey(showAddPeticao, () => setShowAddPeticao(false))
  useEscapeKey(Boolean(contratoAberto), fecharContrato)

  async function salvarEdicaoContrato() {
    if (!contratoAberto) return
    setSalvandoContrato(true)
    const { error } = await supabase.from('documents').update({ content: contratoConteudo }).eq('id', contratoAberto.id)
    setSalvandoContrato(false)
    if (error) {
      mostrarFeedback('erro', 'Não foi possível salvar as alterações do contrato.')
      return
    }
    mostrarFeedback('sucesso', 'Contrato atualizado.')
    setEditandoContrato(false)
  }

  if (loading) return (
    <div className="min-h-[80vh] flex items-center justify-center">
      <div className="w-8 h-8 rounded-full border-2 animate-spin" style={{ borderColor: '#D4AF37', borderTopColor: 'transparent' }}/>
    </div>
  )

  if (!client) return (
    <div className="p-8 text-center text-gray-400">Cliente não encontrado</div>
  )

  const statusColor = isClienteArquivado(client) ? '#888' : '#22C55E'
  const contratos = docs.filter((d: any) => ehContratoDocumento(d.agent_type))
  const procuracoes = docs.filter((d: any) => ehProcuracaoDocumento(d.agent_type))
  const peticoes = docs.filter(
    (d: any) =>
      d.agent_type !== CHECKLIST_ANEXO_AGENT_TYPE &&
      d.agent_type !== EXTRACAO_PDF_AGENT_TYPE &&
      !ehContratoDocumento(d.agent_type) &&
      !ehProcuracaoDocumento(d.agent_type)
  )
  const tipoBeneficioFicha = client.tipo_beneficio || null

  return (
    <PageContainer
      title={
        <PageTitle
          icon={Users}
          accent={formatarNome(client.name) || client.name || 'Cliente'}
        />
      }
      backFallback="/clientes"
      actions={
        <div className="flex items-center gap-2 flex-wrap justify-end">
          <span className="text-xs px-3 py-1 rounded-full font-bold" style={{ background: `${statusColor}18`, color: statusColor }}>
            {isClienteArquivado(client) ? 'Arquivado' : 'Ativo'}
          </span>
          {rotuloStatusFinal(client.status_final) && (
            <span className="text-xs px-3 py-1 rounded-full font-bold" style={{ background: 'rgba(34,197,94,0.12)', color: '#22C55E' }}>
              {rotuloStatusFinal(client.status_final)}
            </span>
          )}
          <button onClick={arquivar} className="px-3 py-1.5 rounded-lg text-xs font-medium transition-all hover:bg-white/5 flex items-center gap-1.5" style={{ border: '1px solid rgba(255,255,255,0.1)', color: '#888' }}>
            <Archive size={13}/> {isClienteArquivado(client) ? 'Reativar' : 'Arquivar'}
          </button>
          <MoverClienteEscritorio
            clientId={String(client.id)}
            officeId={(client.office_id as string | null) || null}
            podeMover={podeMover}
            isLight={isLight}
            onMoved={(destinoId) => {
              setClient((prev: any) =>
                prev
                  ? {
                      ...prev,
                      office_id: destinoId,
                      office_label: rotuloEscritorio(destinoId, accessible),
                    }
                  : prev,
              )
            }}
          />
        </div>
      }
    >
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>

        {/* TOPO: próximo passo + dados básicos */}
        <ProximoPassoCliente
          client={client}
          documentos={metaDocs(docs)}
          temPeticao={peticoes.length > 0}
          tipoBeneficio={tipoBeneficioFicha}
          isLight={isLight}
          onGerarPeticao={() => {
            if (peticoes.length > 0) {
              peticoesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            } else {
              gerarPeticao()
            }
          }}
          onIrDocumentos={() => docsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          onEditarCadastro={() => setEditing(true)}
        />

        {/* PERFIL */}
        <GlassCard intensity={0.5} style={{ padding: 28, marginBottom: 20 }}>
          <div className="flex items-start gap-5 mb-5">
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center font-bold text-xl flex-shrink-0" style={{ background: 'linear-gradient(135deg, #D4AF37, #B8941F)', color: '#000' }}>
              {client.name?.split(' ').map((w: string) => w[0]).slice(0,2).join('').toUpperCase()}
            </div>
            <div className="flex-1">
              {editing ? (
                <input value={form.name || ''} onChange={e => setForm((f: any) => ({ ...f, name: e.target.value }))} className="input-glass w-full px-4 text-lg font-bold mb-2" style={{ height: 48 }} spellCheck={true} />
              ) : (
                <h1 className="text-2xl font-bold mb-1" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>{formatarNome(client.name) || client.name}</h1>
              )}
              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-xs text-gray-400">CPF: {client.cpf}</span>
                {client.zona && <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: 'rgba(212,175,55,0.12)', color: '#D4AF37' }}>{client.zona === 'rural' ? '🌾 Rural' : '🏢 Urbano'}</span>}
                <OfficeBadge
                  label={
                    client.office_label ||
                    rotuloEscritorio((client.office_id as string | null) || null, accessible)
                  }
                  isPersonal={!client.office_id}
                  isLight={isLight}
                />
                <ClienteExemploBadge
                  clientId={String(client.id)}
                  isExemplo={Boolean(client.is_exemplo) || /maria exemplo.*fictíc/i.test(String(client.name || ''))}
                  isLight={isLight}
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              {editing ? (
                <>
                  <button onClick={salvar} disabled={saving} className="btn-gold flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm">
                    <Save size={15}/> {saving ? 'Salvando...' : 'Salvar'}
                  </button>
                  <button onClick={() => { setEditing(false); setForm(client) }} className="px-3 py-2 rounded-xl text-sm" style={{ border: '1px solid rgba(255,255,255,0.1)', color: '#888' }}>
                    <X size={15}/>
                  </button>
                </>
              ) : (
                <button onClick={() => setEditing(true)} className="btn-gold flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold">
                  <Edit2 size={17}/> Editar
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              { icon: Mail, label: 'Email', field: 'email', type: 'email' },
              { icon: Phone, label: 'Telefone', field: 'phone', type: 'tel' },
              { icon: Briefcase, label: 'Profissão', field: 'profession', type: 'text' },
              { icon: User, label: 'Sexo da parte autora', field: 'sexo', type: 'sexo' },
              { icon: MapPin, label: 'Rua', field: 'rua', type: 'text' },
              { icon: MapPin, label: 'Número', field: 'numero', type: 'text' },
              { icon: MapPin, label: 'Bairro', field: 'bairro', type: 'text' },
              { icon: MapPin, label: 'CEP', field: 'cep', type: 'text' },
              { icon: MapPin, label: 'Cidade', field: 'city', type: 'text' },
              { icon: MapPin, label: 'Estado (UF)', field: 'state', type: 'text' },
            ].map(({ icon: Icon, label, field, type }) => (
              <div key={field} className="flex items-start gap-2.5 p-3 rounded-xl" style={{ background: isLight ? '#F8F8F8' : 'rgba(255,255,255,0.02)' }}>
                <Icon size={15} color="#D4AF37" className="flex-shrink-0 mt-0.5"/>
                <div className="flex-1 min-w-0">
                  <div className="text-[10px] text-gray-500 mb-0.5">{label}</div>
                  {editing ? (
                    field === 'state' ? (
                      <select value={form.state || ''} onChange={e => setForm((f: any) => ({ ...f, state: e.target.value }))} className="input-glass w-full px-3 text-sm" style={{ height: 36, cursor: 'pointer' }}>
                        <option value="">—</option>
                        {UFS_BRASIL.map(uf => <option key={uf} value={uf}>{uf}</option>)}
                      </select>
                    ) : field === 'sexo' ? (
                      <>
                        <select
                          value={form.sexo || ''}
                          onChange={e => {
                            const sexo = e.target.value
                            setForm((f: any) => ({
                              ...f,
                              sexo,
                              profession: flexionarAtividadeTimeline(f.profession, sexo),
                            }))
                          }}
                          className="input-glass w-full px-3 text-sm"
                          style={{ height: 36, cursor: 'pointer' }}
                        >
                          <option value="">Selecione</option>
                          <option value="masculino">Masculino</option>
                          <option value="feminino">Feminino</option>
                        </select>
                        {(() => {
                          const avisoSexo = avisoNomeSexoIncompativel(form.name || '', form.sexo || '')
                          return avisoSexo ? (
                            <p className="text-[11px] mt-1" style={{ color: '#D4AF37' }}>
                              {avisoSexo}
                            </p>
                          ) : null
                        })()}
                      </>
                    ) : field === 'cep' ? (
                      <div>
                        <input type="text" value={form.cep || ''} placeholder="00000-000" maxLength={9}
                          onChange={e => setForm((f: Record<string, unknown>) => ({ ...f, cep: mascaraCEP(e.target.value) }))}
                          className="input-glass w-full px-3 text-sm" style={{ height: 36 }}
                          aria-busy={cepLoading}
                          spellCheck={true} />
                        {(cepLoading || cepErro) ? (
                          <p className="text-[10px] mt-0.5" style={{ color: '#888' }}>
                            {cepLoading ? 'Buscando CEP…' : cepErro}
                          </p>
                        ) : null}
                      </div>
                    ) : field === 'phone' ? (
                      <input
                        type="tel"
                        value={form.phone || ''}
                        placeholder="(99) 9 9999-9999"
                        onChange={e =>
                          setForm((f: Record<string, unknown>) => ({
                            ...f,
                            phone: mascaraTelefone(e.target.value),
                          }))
                        }
                        className="input-glass w-full px-3 text-sm"
                        style={{ height: 36 }}
                        inputMode="tel"
                      />
                    ) : (
                      <input type={type === 'sexo' ? 'text' : type} value={form[field] || ''} onChange={e => setForm((f: any) => ({ ...f, [field]: e.target.value }))} className="input-glass w-full px-3 text-sm" style={{ height: 36 }} spellCheck={type === 'text'}/>
                    )
                  ) : (
                    <div className="text-sm truncate" style={{ color: isLight ? '#1E1E1E' : '#ccc' }}>
                      {field === 'sexo'
                        ? (form.sexo === 'masculino' ? 'Masculino' : form.sexo === 'feminino' ? 'Feminino' : '—')
                        : field === 'phone'
                          ? (formatarTelefoneDocumento(client.phone) || '—')
                          : field === 'cep'
                            ? (formatarCepDocumento(client.cep) || '—')
                            : (client[field] || '—')}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Qualificação para modelos prontos (contrato/procuração) */}
          <div className="mt-4 pt-4" style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
            <p className="text-xs font-semibold mb-3" style={{ color: isLight ? '#1E1E1E' : '#ddd' }}>
              Dados para documentos (modelos prontos)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { label: 'Estado civil', field: 'estado_civil', kind: 'estado_civil' as const },
                { label: 'Nacionalidade', field: 'nacionalidade', kind: 'text' as const },
                { label: 'Data de nascimento', field: 'data_nascimento', kind: 'date' as const },
                { label: 'RG — órgão emissor', field: 'rg_orgao_emissor', kind: 'text' as const },
                { label: 'RG — UF', field: 'rg_uf', kind: 'text' as const },
                { label: 'Complemento do endereço', field: 'complemento', kind: 'text' as const },
              ].map(({ label, field, kind }) => (
                <label key={field} className="block text-[10px] text-gray-500">
                  {label}
                  {editing ? (
                    kind === 'estado_civil' ? (
                      <select
                        className="input-glass w-full mt-0.5 px-3 text-sm"
                        style={{ height: 36 }}
                        value={String(form[field] ?? '')}
                        onChange={(e) =>
                          setForm((f: Record<string, unknown>) => ({
                            ...f,
                            [field]: e.target.value,
                          }))
                        }
                      >
                        <option value="" style={{ background: '#111' }}>Selecionar...</option>
                        {opcoesEstadoCivilComLegado(String(form[field] ?? '')).map((opt) => (
                          <option key={opt} value={opt} style={{ background: '#111' }}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={kind === 'date' ? 'date' : 'text'}
                        className="input-glass w-full mt-0.5 px-3 text-sm"
                        style={{ height: 36 }}
                        value={String(form[field] ?? '')}
                        onChange={(e) =>
                          setForm((f: Record<string, unknown>) => ({
                            ...f,
                            [field]: e.target.value,
                          }))
                        }
                      />
                    )
                  ) : (
                    <div className="text-sm mt-0.5" style={{ color: isLight ? '#1E1E1E' : '#ccc' }}>
                      {String(client?.[field] ?? '—')}
                    </div>
                  )}
                </label>
              ))}
              <label className="block text-[10px] text-gray-500">
                Sabe assinar?
                {editing ? (
                  <select
                    className="input-glass w-full mt-0.5 px-3 text-sm"
                    style={{ height: 36 }}
                    value={
                      form.sabe_assinar === false
                        ? 'nao'
                        : form.sabe_assinar === true
                          ? 'sim'
                          : ''
                    }
                    onChange={(e) =>
                      setForm((f: Record<string, unknown>) => ({
                        ...f,
                        sabe_assinar:
                          e.target.value === 'sim'
                            ? true
                            : e.target.value === 'nao'
                              ? false
                              : null,
                      }))
                    }
                  >
                    <option value="">—</option>
                    <option value="sim">Sim</option>
                    <option value="nao">Não</option>
                  </select>
                ) : (
                  <div className="text-sm mt-0.5" style={{ color: isLight ? '#1E1E1E' : '#ccc' }}>
                    {client?.sabe_assinar === false
                      ? 'Não'
                      : client?.sabe_assinar === true
                        ? 'Sim'
                        : '—'}
                  </div>
                )}
              </label>
              <label className="block text-[10px] text-gray-500">
                Curatela / interdição?
                {editing ? (
                  <select
                    className="input-glass w-full mt-0.5 px-3 text-sm"
                    style={{ height: 36 }}
                    value={
                      form.curatela === true
                        ? 'sim'
                        : form.curatela === false
                          ? 'nao'
                          : ''
                    }
                    onChange={(e) =>
                      setForm((f: Record<string, unknown>) => ({
                        ...f,
                        curatela:
                          e.target.value === 'sim'
                            ? true
                            : e.target.value === 'nao'
                              ? false
                              : null,
                      }))
                    }
                  >
                    <option value="">—</option>
                    <option value="sim">Sim</option>
                    <option value="nao">Não</option>
                  </select>
                ) : (
                  <div className="text-sm mt-0.5" style={{ color: isLight ? '#1E1E1E' : '#ccc' }}>
                    {client?.curatela === true
                      ? 'Sim'
                      : client?.curatela === false
                        ? 'Não'
                        : '—'}
                  </div>
                )}
              </label>
            </div>

            {(editing || form.sabe_assinar === false || client?.sabe_assinar === false) && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
                {[
                  { label: 'Rogado — nome', field: 'rogado_nome' },
                  { label: 'Rogado — CPF', field: 'rogado_cpf' },
                  { label: 'Rogado — RG', field: 'rogado_rg' },
                ].map(({ label, field }) => (
                  <label key={field} className="block text-[10px] text-gray-500">
                    {label}
                    {editing ? (
                      <input
                        className="input-glass w-full mt-0.5 px-3 text-sm"
                        style={{ height: 36 }}
                        value={String(form[field] ?? '')}
                        onChange={(e) =>
                          setForm((f: Record<string, unknown>) => ({
                            ...f,
                            [field]: e.target.value,
                          }))
                        }
                      />
                    ) : (
                      <div className="text-sm mt-0.5" style={{ color: isLight ? '#1E1E1E' : '#ccc' }}>
                        {String(client?.[field] ?? '—')}
                      </div>
                    )}
                  </label>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
              {[
                { label: 'Representante legal — nome', field: 'representante_nome' },
                { label: 'Representante — CPF', field: 'representante_cpf' },
                { label: 'Representante — RG', field: 'representante_rg' },
                { label: 'Representante — estado civil', field: 'representante_estado_civil' },
                { label: 'Representante — profissão', field: 'representante_profissao' },
              ].map(({ label, field }) => (
                <label key={field} className="block text-[10px] text-gray-500">
                  {label}
                  {editing ? (
                    field === 'representante_estado_civil' ? (
                      <select
                        className="input-glass w-full mt-0.5 px-3 text-sm"
                        style={{ height: 36 }}
                        value={String(form[field] ?? '')}
                        onChange={(e) =>
                          setForm((f: Record<string, unknown>) => ({
                            ...f,
                            [field]: e.target.value,
                          }))
                        }
                      >
                        <option value="" style={{ background: '#111' }}>Selecionar...</option>
                        {opcoesEstadoCivilComLegado(String(form[field] ?? '')).map((opt) => (
                          <option key={opt} value={opt} style={{ background: '#111' }}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        className="input-glass w-full mt-0.5 px-3 text-sm"
                        style={{ height: 36 }}
                        value={String(form[field] ?? '')}
                        onChange={(e) =>
                          setForm((f: Record<string, unknown>) => ({
                            ...f,
                            [field]: e.target.value,
                          }))
                        }
                      />
                    )
                  ) : (
                    <div className="text-sm mt-0.5" style={{ color: isLight ? '#1E1E1E' : '#ccc' }}>
                      {String(client?.[field] ?? '—')}
                    </div>
                  )}
                </label>
              ))}
              <label className="block text-[10px] text-gray-500">
                Qualidade (pai/mãe/tutor/curador)
                {editing ? (
                  <select
                    className="input-glass w-full mt-0.5 px-3 text-sm"
                    style={{ height: 36 }}
                    value={String(form.representante_qualidade || '')}
                    onChange={(e) =>
                      setForm((f: Record<string, unknown>) => ({
                        ...f,
                        representante_qualidade: e.target.value,
                      }))
                    }
                  >
                    <option value="">—</option>
                    <option value="pai">pai</option>
                    <option value="mãe">mãe</option>
                    <option value="tutor">tutor</option>
                    <option value="curador">curador</option>
                  </select>
                ) : (
                  <div className="text-sm mt-0.5" style={{ color: isLight ? '#1E1E1E' : '#ccc' }}>
                    {String(client?.representante_qualidade ?? '—')}
                  </div>
                )}
              </label>
            </div>
          </div>
        </GlassCard>

        {/* Relatório pessoal → Sobre o caso + Observações → documentos → histórico */}
        <RelatorioPessoalCliente
          cliente={client}
          documentos={docs}
          isLight={isLight}
        />

        <DadosContratoCliente clientId={String(id)} isLight={isLight} />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-0 lg:gap-4">
          <SobreOCasoCliente
            clientId={String(id)}
            valorInicial={client.notes}
            isLight={isLight}
            onAtualizar={(patch) => {
              setClient((c: any) => ({ ...c, ...patch }))
              setForm((f: any) => ({ ...f, ...patch }))
            }}
          />

          <ObservacoesRelevantesCliente
            clientId={String(id)}
            valorInicial={client.observacoes_relevantes}
            isLight={isLight}
            onAtualizar={(patch) => {
              setClient((c: any) => ({ ...c, ...patch }))
              setForm((f: any) => ({ ...f, ...patch }))
            }}
          />
        </div>

        <PainelCrmCliente
          clientId={String(id)}
          ultimoContato={client.last_contact_at}
          responsavelId={client.assigned_lawyer_id}
          membros={membros}
          nomesExtras={nomesExtras}
          isLight={isLight}
          onAtualizar={(patch) => {
            setClient((c: any) => ({ ...c, ...patch }))
            setForm((f: any) => ({ ...f, ...patch }))
          }}
        />

        <div className="mb-6">
          <EtapaFunilCliente
            clientId={String(id)}
            stage={client.stage || client.etapa_funil}
            isLight={isLight}
            onAtualizar={(patch) => setClient((c: any) => ({ ...c, ...patch }))}
          />
        </div>

        {/* CHECKLIST INSS — resumo X/Y + pendências + upload */}
        <div ref={docsSectionRef}>
        <ResumoDocumentosCliente
          clientId={id as string}
          clientName={client.name}
          phone={client.whatsapp || client.phone}
          tipoBeneficio={tipoBeneficioFicha}
          documentos={metaDocs(docs)}
          isLight={isLight}
          onTipoBeneficioChange={() => {
            /* sem coluna tipo_beneficio — ResumoDocumentosCliente grava em zone */
          }}
          onDocsAtualizados={(docsAtuais) => {
            // Mantém ids/created_at dos docs já carregados; anexa os novos metadados.
            setDocs((prev) => {
              const existentes = new Set(prev.map((d: any) => `${d.title}|${d.agent_type}|${d.form_data?.file_name}`))
              const extras = docsAtuais
                .filter((m) => !existentes.has(`${m.title}|${m.agent_type}|${m.file_name}`))
                .map((m, i) => ({
                  id: `local-${Date.now()}-${i}`,
                  title: m.title,
                  type: m.type,
                  agent_type: m.agent_type,
                  form_data: m.form_data,
                  qualidade_pendente: Boolean(m.qualidade_pendente),
                  created_at: new Date().toISOString(),
                  client_id: id,
                  client_name: client.name,
                  status: 'uploaded',
                }))
              return [...extras, ...prev]
            })
          }}
        />
        </div>

        {/* Extração de sentenças / acórdãos / petições longas */}
        <div className="mb-6">
          <ExtracaoPdfDocumento
            clientId={id as string}
            clientName={client.name}
            clientCpf={client.cpf}
            isLight={isLight}
            onConcluido={({ documentId, extracao, title }) => {
              setDocs((prev) => [
                {
                  id: documentId,
                  title,
                  agent_type: EXTRACAO_PDF_AGENT_TYPE,
                  form_data: { file_name: title, origem: 'extracao-pdf' },
                  created_at: new Date().toISOString(),
                  client_id: id,
                  client_name: client.name,
                  status: 'extracted',
                  extracao_json: extracao,
                },
                ...prev,
              ])
            }}
          />
        </div>

        {/* Anexos de prova com marcador de qualidade */}
        {docs.some((d: any) => d.agent_type === CHECKLIST_ANEXO_AGENT_TYPE) && (
          <GlassCard intensity={0.3} style={{ padding: 24, marginBottom: 20 }}>
            <h3 className="font-bold flex items-center gap-2 mb-3" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
              <FileText size={18} color="#D4AF37" /> Documentos anexados
            </h3>
            <div className="space-y-2">
              {docs
                .filter((d: any) => d.agent_type === CHECKLIST_ANEXO_AGENT_TYPE)
                .map((d: any, i: number) => {
                  const qualidade = Boolean(d.form_data?.qualidade_pendente)
                  return (
                    <div
                      key={d.id || i}
                      className="flex items-center gap-3 p-3 rounded-xl"
                      style={{ border: '1px solid rgba(255,255,255,0.05)' }}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium truncate" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
                          {d.title || d.form_data?.file_name || 'Anexo'}
                        </div>
                        <div className="text-xs text-gray-500">
                          {d.created_at ? new Date(d.created_at).toLocaleDateString('pt-BR') : '—'}
                        </div>
                      </div>
                      {qualidade && <BadgeQualidadePendente />}
                    </div>
                  )
                })}
            </div>
          </GlassCard>
        )}

        {/* AÇÕES RÁPIDAS — geração por modelo + atalhos */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
          <button
            type="button"
            onClick={() => setGerarModeloTipo('peticao')}
            className="btn-gold flex items-center justify-center gap-2 py-3 rounded-2xl text-sm font-bold"
          >
            <Scale size={17}/> Gerar petição
          </button>
          <button
            type="button"
            onClick={() => setGerarModeloTipo('contrato_servicos')}
            className="flex items-center justify-center gap-2 py-3 rounded-2xl text-sm font-bold transition-all hover:bg-white/5"
            style={{ border: '1px solid rgba(212,175,55,0.35)', color: '#D4AF37' }}
          >
            <Handshake size={17}/> Gerar contrato
          </button>
          <button
            type="button"
            onClick={() => setGerarModeloTipo('contrato_honorarios')}
            className="flex items-center justify-center gap-2 py-3 rounded-2xl text-sm font-bold transition-all hover:bg-white/5"
            style={{ border: '1px solid rgba(212,175,55,0.35)', color: '#D4AF37' }}
          >
            <Briefcase size={17}/> Gerar honorários
          </button>
          <button
            type="button"
            onClick={gerarPeticao}
            className="flex items-center justify-center gap-2 py-3 rounded-2xl text-sm font-bold transition-all hover:bg-white/5"
            style={{ border: '1px solid rgba(255,255,255,0.1)', color: '#888' }}
            title="Fluxo de petição"
          >
            <Bot size={17}/> Petição com IA
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3 mb-6">
          <Link href={`/ia?cliente=${encodeURIComponent(client.name)}`} className="flex items-center justify-center gap-2 py-2.5 rounded-2xl text-sm font-medium transition-all hover:bg-white/5" style={{ border: '1px solid rgba(212,175,55,0.25)', color: '#D4AF37' }}>
            <MarpleLogoIcon size={16} /> Consultar IA
          </Link>
          <Link href={`/jurisprudencia`} className="flex items-center justify-center gap-2 py-2.5 rounded-2xl text-sm font-medium transition-all hover:bg-white/5" style={{ border: '1px solid rgba(255,255,255,0.1)', color: '#888' }}>
            <FileText size={16}/> Jurisprudência
          </Link>
        </div>

        <LinkPortalCliente clientId={id as string} isLight={isLight} />

        <LinkAceiteCliente clientId={id as string} isLight={isLight} />

        <WhatsAppConsentimento
          clientId={id as string}
          optInEm={client?.whatsapp_opt_in_em}
          optOutEm={client?.whatsapp_opt_out_em}
          isLight={isLight}
          onChange={() => {
            void (async () => {
              const { data } = await supabase
                .from('clients')
                .select('whatsapp_opt_in_em, whatsapp_opt_out_em')
                .eq('id', id)
                .maybeSingle()
              if (data) {
                setClient((c: Record<string, unknown> | null) =>
                  c
                    ? {
                        ...c,
                        whatsapp_opt_in_em: data.whatsapp_opt_in_em,
                        whatsapp_opt_out_em: data.whatsapp_opt_out_em,
                      }
                    : c,
                )
              }
            })()
          }}
        />

        <GlassCard intensity={0.3} style={{ padding: 24, marginBottom: 20 }}>
          <h3 className="font-bold mb-1" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
            Privacidade e dados (LGPD)
          </h3>
          <p className="text-xs mb-2" style={{ color: isLight ? '#5E5E5E' : '#888' }}>
            Exportação e exclusão manual de anexos, resumos de IA e documentos não assinados deste cliente.
          </p>
          <ExportarDadosCliente
            clientId={id as string}
            clientName={client?.name}
            isLight={isLight}
          />
          <ApagarDadosCliente
            clientId={id as string}
            clientName={client?.name}
            isLight={isLight}
            onConcluido={() => {
              router.refresh()
            }}
          />
        </GlassCard>

        {/* CONTRATOS E PROCURAÇÕES — /contratos (ou modelos / catálogo) */}
        <GlassCard intensity={0.3} style={{ padding: 24, marginBottom: 20 }}>
          <div className="flex items-center justify-between mb-3 gap-2 flex-wrap">
            <h3 className="font-bold flex items-center gap-2" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
              <Briefcase size={18} color="#D4AF37"/> Contratos e Procurações ({contratos.length + procuracoes.length})
            </h3>
            <Link
              href="/contratos"
              className="btn-gold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1"
            >
              <Plus size={13}/> Gerar em Contratos
            </Link>
          </div>
          {contratos.length === 0 && procuracoes.length === 0 ? (
            <div className="text-center py-8">
              <Briefcase size={32} color="#333" className="mx-auto mb-2"/>
              <p className="text-sm text-gray-500 mb-3">Nenhum contrato ou procuração salvo ainda</p>
              <Link
                href="/contratos"
                className="btn-gold px-5 py-2 rounded-xl text-sm inline-block"
              >
                Gerar contrato ou procuração →
              </Link>
            </div>
          ) : (
            <div className="space-y-2">
              {[...contratos, ...procuracoes].map((d: any) => (
                <div key={d.id} className="flex items-center gap-3 p-3 rounded-xl" style={{ border: '1px solid rgba(255,255,255,0.05)' }}>
                  <div className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(212,175,55,0.12)' }}>
                    <Briefcase size={15} color="#D4AF37"/>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>{d.title || rotuloTipoDocumentoEscritorio(d.agent_type)}</div>
                    <div className="text-xs text-gray-500">
                      {rotuloTipoDocumentoEscritorio(d.agent_type)} · {d.created_at ? new Date(d.created_at).toLocaleDateString('pt-BR') : '—'}
                    </div>
                  </div>
                  <button onClick={() => abrirContrato(d)} className="px-3 py-1.5 rounded-lg text-xs font-medium transition-all hover:bg-white/5 flex items-center gap-1.5" style={{ border: '1px solid rgba(212,175,55,0.3)', color: '#D4AF37' }}>
                    <Eye size={13}/> Abrir
                  </button>
                </div>
              ))}
            </div>
          )}
        </GlassCard>

        {/* HISTÓRICO DE PETIÇÕES — centralizado por protocolo */}
        <div ref={peticoesSectionRef}>
        <GlassCard intensity={0.3} style={{ padding: 24 }}>
          <div className="flex items-center justify-between mb-3 gap-2 flex-wrap">
            <h3 className="font-bold flex items-center gap-2" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
              <Clock size={18} color="#D4AF37"/> Histórico de Petições ({peticoes.length})
            </h3>
            <button onClick={() => setShowAddPeticao(true)} className="btn-gold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1">
              <Plus size={13}/> Adicionar petição antiga
            </button>
          </div>
          {peticoes.length === 0 && processos.length === 0 ? (
            <div className="text-center py-8">
              <FileText size={32} color="#333" className="mx-auto mb-2"/>
              <p className="text-sm text-gray-500 mb-3">Nenhuma petição gerada ainda</p>
              <button onClick={gerarPeticao} className="btn-gold px-5 py-2 rounded-xl text-sm">
                Gerar primeira petição →
              </button>
            </div>
          ) : (
            <PastasDocumentos
              documentos={peticoes}
              clientes={[{ id: String(id), name: client.name, cpf: client.cpf, status: client.status }]}
              processos={processos}
              isLight={isLight}
              modoCliente
              clientIdFiltro={String(id)}
              emptyMessage="Nenhuma petição neste histórico"
              renderDocumento={(d) => (
                <button
                  type="button"
                  onClick={() => void abrirContrato(d)}
                  className="w-full flex items-center gap-3 p-3 rounded-xl transition-colors hover:bg-white/5 text-left"
                  style={{ border: '1px solid rgba(255,255,255,0.05)' }}
                >
                  <div className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(212,175,55,0.12)' }}>
                    <FileText size={15} color="#D4AF37"/>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>{d.title || d.agent_type || 'Petição'}</div>
                    <div className="text-xs text-gray-500">{new Date(d.created_at).toLocaleDateString('pt-BR')}</div>
                  </div>
                  <span className="text-[10px] px-2 py-1 rounded-full font-bold" style={{ background: 'rgba(34,197,94,0.12)', color: '#22C55E' }}>Concluído</span>
                </button>
              )}
            />
          )}
        </GlassCard>
        </div>

        {/* Histórico de ações / anotações */}
        <div className="mt-5">
          <ObservacoesHistoricoCliente
            clientId={String(id)}
            membros={membros}
            isLight={isLight}
          />
        </div>

        <HistoricoAprovacoesCliente clientId={id as string} isLight={isLight} />
      </motion.div>

      {showAddPeticao && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.8)' }} onClick={() => setShowAddPeticao(false)}>
          <div className="w-full max-w-lg rounded-2xl p-6" style={{ background: '#0A0A0A', border: '1px solid rgba(212,175,55,0.2)' }} onClick={e => e.stopPropagation()}>
            <h3 className="font-bold text-white mb-4">Adicionar Petição ao Histórico</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-gray-400 mb-1">Título *</label>
                <input value={novaPeticao.titulo} onChange={e => setNovaPeticao(p => ({ ...p, titulo: e.target.value }))} placeholder="Ex: Aposentadoria Rural — 2024" className="input-glass w-full px-4 text-sm" style={{ height: 44 }} spellCheck={true} />
              </div>
              <div>
                <label className="block text-xs text-gray-400 mb-1">Data (opcional)</label>
                <input type="date" value={novaPeticao.created_at} onChange={e => setNovaPeticao(p => ({ ...p, created_at: e.target.value }))} className="input-glass w-full px-4 text-sm" style={{ height: 44 }}/>
              </div>
              <div>
                <label className="block text-xs text-gray-400 mb-1">Conteúdo / Histórico *</label>
                <textarea value={novaPeticao.conteudo} onChange={e => setNovaPeticao(p => ({ ...p, conteudo: e.target.value }))} placeholder="Cole aqui o texto da petição ou um resumo do histórico..." className="input-glass w-full px-4 text-sm" style={{ height: 120, resize: 'none', paddingTop: 10 }} spellCheck={true} />
              </div>
              <div className="flex gap-2">
                <button onClick={adicionarPeticaoManual} disabled={salvandoPeticao} className="btn-gold flex-1 py-2.5 rounded-xl text-sm font-bold">
                  {salvandoPeticao ? 'Salvando...' : 'Salvar no histórico'}
                </button>
                <button onClick={() => setShowAddPeticao(false)} className="px-4 py-2.5 rounded-xl text-sm" style={{ border: '1px solid rgba(255,255,255,0.1)', color: '#888' }}>Cancelar</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {contratoAberto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.8)' }} onClick={fecharContrato}>
          <div className="w-full max-w-3xl max-h-[85vh] overflow-auto rounded-2xl p-8" style={{ background: '#0A0A0A', border: '1px solid rgba(212,175,55,0.2)' }} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4 gap-3">
              <div>
                <h2 className="text-xl font-bold text-white">{contratoAberto.title || 'Contrato de Honorários'}</h2>
                <p className="text-xs mt-1" style={{ color: '#888' }}>
                  {rotuloTipoDocumentoEscritorio(contratoAberto.agent_type)}
                  {contratoAberto.created_at ? ` · ${new Date(contratoAberto.created_at).toLocaleDateString('pt-BR')}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                {!carregandoContrato && !editandoContrato && (
                  <button onClick={() => setEditandoContrato(true)} className="text-xs px-3 py-1.5 rounded-lg flex items-center gap-1.5" style={{ border: '1px solid rgba(212,175,55,0.3)', color: '#D4AF37' }}>
                    <Edit2 size={13}/> Editar
                  </button>
                )}
                {!carregandoContrato && (
                  <DownloadButtons text={contratoConteudo} fileName={(contratoAberto.title || 'contrato-honorarios').replace(/\s+/g, '-').toLowerCase()} />
                )}
                <button onClick={fecharContrato} className="hover:text-white text-lg ml-1 text-gray-400">X</button>
              </div>
            </div>

            {carregandoContrato ? (
              <div className="flex items-center justify-center py-16">
                <div className="w-6 h-6 rounded-full border-2 animate-spin" style={{ borderColor: '#D4AF37', borderTopColor: 'transparent' }}/>
              </div>
            ) : editandoContrato ? (
              <div>
                <textarea
                  value={contratoConteudo}
                  onChange={e => setContratoConteudo(e.target.value)}
                  className="input-glass w-full px-4 py-3 text-sm font-mono"
                  style={{ height: 420, resize: 'vertical' }} spellCheck={true} />
                <div className="flex gap-2 mt-3">
                  <button onClick={salvarEdicaoContrato} disabled={salvandoContrato} className="btn-gold flex-1 py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2">
                    <Save size={15}/> {salvandoContrato ? 'Salvando...' : 'Salvar alterações'}
                  </button>
                  <button onClick={() => setEditandoContrato(false)} className="px-4 py-2.5 rounded-xl text-sm" style={{ border: '1px solid rgba(255,255,255,0.1)', color: '#888' }}>Cancelar</button>
                </div>
              </div>
            ) : (
              <div className="font-mono text-xs leading-relaxed whitespace-pre-wrap" style={{ color: '#ccc' }}>
                {contratoConteudo || 'Conteúdo não disponível.'}
              </div>
            )}
          </div>
        </div>
      )}

      {gerarModeloTipo && (
        <GerarDocumentoModelo
          open={Boolean(gerarModeloTipo)}
          onClose={() => setGerarModeloTipo(null)}
          tipo={gerarModeloTipo}
          cliente={client}
          isLight={isLight}
          onSalvo={(doc) => {
            setDocs((prev) => [
              {
                id: doc.id,
                title: doc.title,
                agent_type: doc.agent_type,
                created_at: new Date().toISOString(),
                client_id: id,
                client_name: client.name,
                status: 'generated',
              },
              ...prev.filter((d: any) => d.id !== doc.id),
            ])
            mostrarFeedback('sucesso', 'Documento gerado e salvo no histórico.')
          }}
        />
      )}

      <FeedbackToast feedback={feedback} />
    </PageContainer>
  )
}