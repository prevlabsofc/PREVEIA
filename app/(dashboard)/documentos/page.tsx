'use client'
import { showToast } from '@/lib/ui/toast'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { FileText, Search, Eye, Plus, Trash2, X, Link2, User, FileSearch } from 'lucide-react'
import { FadeUp } from '@/components/motion/Stagger'
import { TabTransition } from '@/components/motion/TabTransition'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEscapeKey } from '@/lib/use-escape-key'
import { usePeticaoGate } from '@/components/peticao/PeticaoGateProvider'
import { GlassCard } from '@/components/GlassCard'
import { ClienteCombobox } from '@/components/clientes/ClienteCombobox'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageTitle } from '@/components/ui/PageTitle'
import { PastasDocumentos } from '@/components/documentos/PastasDocumentos'
import { ExtracaoPdfDocumento } from '@/components/documentos/ExtracaoPdfDocumento'
import { PeticaoEditorComPreview } from '@/components/peticao/PeticaoEditorComPreview'
import { ListScopeSelector } from '@/components/office/ListScopeSelector'
import { OfficeBadge } from '@/components/office/OfficeBadge'
import { OfficeMultiFilter } from '@/components/office/OfficeMultiFilter'
import { useOfficeScope } from '@/components/office/OfficeProvider'
import { carregarMembrosEscritorio } from '@/lib/equipe'
import { extrairNumeroProtocoloDoc, formatarCpfExibicao } from '@/lib/documentos-pastas'
import { formatarNome, formatarTituloDocumento } from '@/lib/texto'
import type { ProcessoParaPasta } from '@/lib/documentos-pastas'
import {
  EXTRACAO_PDF_AGENT_TYPE,
  normalizarExtracao,
  type ExtracaoDocumentoPdf,
} from '@/lib/extracao-documento-pdf'
import { normalizarEstiloPeticao, type EstiloPeticao } from '@/lib/peticao-export'
import {
  PERSONAL_OFFICE_ID,
  listScopeOfficeIds,
  readListScope,
  rotuloEscritorio,
  writeListScope,
  type ListScopeMode,
} from '@/lib/office-scope'
import { filtrarPorEscritoriosSelecionados } from '@/lib/clients-scope'
import { carregarPermissoesUsuario, usuarioPode } from '@/lib/permissions/office-roles'
import type { Database } from '@/lib/supabase/database.types'
import {
  isUndefinedColumnError,
  logUndefinedColumnOnce,
} from '@/lib/supabase/query-errors'

const supabase = createBrowserClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)

interface Client {
  id: string
  name: string
  cpf?: string
  status?: string | null
}

interface Doc {
  id: string
  title?: string
  type?: string
  agent_type?: string
  client_id?: string | null
  client_name?: string | null
  content?: string
  created_at: string
  form_data?: Record<string, unknown> | null
  processo_id?: string | null
  numero_processo?: string | null
  protocolo?: string | null
  extracao_json?: ExtracaoDocumentoPdf | null
  office_id?: string | null
  lawyer_id?: string | null
}

function docTypeLabel(d: Doc) {
  if (d.agent_type === 'contrato' || d.agent_type?.startsWith('contrato-honorarios')) {
    return formatarTituloDocumento(d.title) || 'Contrato'
  }
  if (d.agent_type === 'procuracao' || d.agent_type?.startsWith('procuracao')) {
    return formatarTituloDocumento(d.title) || 'Procuração'
  }
  return formatarTituloDocumento(d.title) || formatarTituloDocumento(d.agent_type) || d.type || 'Petição'
}

export default function DocumentosPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { runWithPeticaoGate } = usePeticaoGate()
  const { accessible, selectedOfficeId, currentOffice } = useOfficeScope()
  const [docs, setDocs] = useState<Doc[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [processos, setProcessos] = useState<ProcessoParaPasta[]>([])
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [listScope, setListScope] = useState<ListScopeMode>('current')
  const [officeFilterIds, setOfficeFilterIds] = useState<string[]>([])
  const [scopeReady, setScopeReady] = useState(false)

  useEffect(() => {
    setListScope(readListScope())
    setScopeReady(true)
  }, [])
  const [selected, setSelected] = useState<Doc | null>(null)
  const [linkingDoc, setLinkingDoc] = useState<Doc | null>(null)

  useEscapeKey(Boolean(selected) && !linkingDoc, () => setSelected(null))
  useEscapeKey(Boolean(linkingDoc), () => setLinkingDoc(null))
  const [linkClientId, setLinkClientId] = useState('')
  const [linkManualName, setLinkManualName] = useState('')
  const [savingLink, setSavingLink] = useState(false)
  const [mostrarArquivados, setMostrarArquivados] = useState(false)
  const [extracaoSelecionada, setExtracaoSelecionada] = useState<{
    documentId: string
    extracao: ExtracaoDocumentoPdf
    title?: string | null
    clientId?: string | null
    clientName?: string | null
  } | null>(null)
  const [selectedContent, setSelectedContent] = useState('')
  const [selectedTitle, setSelectedTitle] = useState('')
  const [loadingDocContent, setLoadingDocContent] = useState(false)
  const [estiloPeticao, setEstiloPeticao] = useState<EstiloPeticao>('moderno')
  const [corPeticao, setCorPeticao] = useState('#1d4ed8')

  const [isLight, setIsLight] = useState(false)
  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  const load = useCallback(async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const scope = listScopeOfficeIds(listScope, selectedOfficeId, accessible)
      const officeForPerms = scope.officeIds[0] || currentOffice?.id || null
      const perms = await carregarPermissoesUsuario(supabase, user.id, officeForPerms)
      const onlyOwn = !usuarioPode(perms, 'view_all_clients')

      const membros = await carregarMembrosEscritorio(
        supabase,
        user.id,
        scope.officeIds.length ? scope.officeIds : undefined,
      )
      const memberIds = membros.map((m) => m.id)

      let clientList: any[] = []
      try {
        let cq = supabase.from('clients').select('id, name, cpf, status, office_id')
        if (scope.officeIds.length === 1) cq = cq.eq('office_id', scope.officeIds[0])
        else if (scope.officeIds.length > 1) cq = cq.in('office_id', scope.officeIds)
        else cq = cq.in('lawyer_id', memberIds.length ? memberIds : [user.id])
        if (onlyOwn) cq = cq.eq('lawyer_id', user.id)
        const r1 = await cq.order('name')
        clientList = ((r1.data as any[]) || []).map((c) => ({ ...c, name: c.name || c.nome }))
        if (scope.includePersonal) {
          const { data: pessoais } = await supabase
            .from('clients')
            .select('id, name, cpf, status, office_id')
            .is('office_id', null)
            .eq('lawyer_id', user.id)
          const ids = new Set(clientList.map((c) => c.id))
          for (const c of pessoais || []) {
            if (!ids.has(c.id)) clientList.push({ ...c, name: c.name || '' })
          }
        }
      } catch {
        clientList = []
      }

      // Causa do descompasso com o dashboard: dashboard_resumo (SECURITY DEFINER)
      // conta docs do escritório E pessoais (office_id null); a listagem filtrava só
      // por office_id no escopo "current" (includePersonal=false) e, se o SELECT
      // quebrava por coluna opcional, ficava vazio sem fallback — daí "Nenhum
      // documento" com o card mostrando 2 petições (ex.: rascunhos do cliente exemplo).
      // Sem type/file_url/mime_type/qualidade_pendente/content (content sob demanda).
      const uid = user.id
      const DOCS_LIST_COLS =
        'id, title, agent_type, client_id, client_name, created_at, form_data, processo_id, numero_processo, protocolo, extracao_json, office_id, lawyer_id, status' as const
      const DOCS_LIST_COLS_SAFE =
        'id, title, agent_type, client_id, client_name, created_at, form_data, office_id, lawyer_id, status' as const

      let docsQuery = supabase
        .from('documents')
        .select(DOCS_LIST_COLS)
        .order('created_at', { ascending: false })
        .limit(200)
      if (scope.officeIds.length === 1) docsQuery = docsQuery.eq('office_id', scope.officeIds[0])
      else if (scope.officeIds.length > 1) docsQuery = docsQuery.in('office_id', scope.officeIds)
      else docsQuery = docsQuery.in('lawyer_id', memberIds.length ? memberIds : [uid])
      if (onlyOwn) docsQuery = docsQuery.eq('lawyer_id', uid)

      let docsData: Doc[] = []
      let docsCols: typeof DOCS_LIST_COLS | typeof DOCS_LIST_COLS_SAFE = DOCS_LIST_COLS
      {
        const first = await docsQuery
        if (first.error) {
          if (isUndefinedColumnError(first.error)) {
            logUndefinedColumnOnce('documentos.documents', first.error)
            docsCols = DOCS_LIST_COLS_SAFE
            let retryQ = supabase
              .from('documents')
              .select(DOCS_LIST_COLS_SAFE)
              .order('created_at', { ascending: false })
              .limit(200)
            if (scope.officeIds.length === 1) retryQ = retryQ.eq('office_id', scope.officeIds[0])
            else if (scope.officeIds.length > 1) retryQ = retryQ.in('office_id', scope.officeIds)
            else retryQ = retryQ.in('lawyer_id', memberIds.length ? memberIds : [uid])
            if (onlyOwn) retryQ = retryQ.eq('lawyer_id', uid)
            const retry = await retryQ
            if (retry.error) {
              console.error('[documentos] documents fallback:', retry.error.message)
            } else {
              docsData = (retry.data as unknown as Doc[]) || []
            }
          } else {
            console.error('[documentos] documents:', first.error.message)
          }
        } else {
          docsData = (first.data as unknown as Doc[]) || []
        }
      }

      const [{ data: procs }, { data: lawyer }] = await Promise.all([
        (() => {
          let pq = supabase
            .from('processos')
            .select('id, numero, tribunal, cliente_id, office_id')
            .limit(200)
          if (scope.officeIds.length === 1) pq = pq.eq('office_id', scope.officeIds[0])
          else if (scope.officeIds.length > 1) pq = pq.in('office_id', scope.officeIds)
          else pq = pq.in('lawyer_id', memberIds.length ? memberIds : [uid])
          return pq
        })(),
        // estilo_peticao só após migration — até lá default 'moderno'
        supabase.from('lawyers').select('cor_peticao').eq('id', uid).maybeSingle(),
      ])

      // Alinha com dashboard_resumo: sempre inclui pessoais (office_id null) do advogado
      // quando há filtro por escritório — rascunhos/exemplo sem office_id não somem.
      if (scope.officeIds.length > 0) {
        const { data: pessoais } = await supabase
          .from('documents')
          .select(docsCols)
          .is('office_id', null)
          .eq('lawyer_id', uid)
          .limit(100)
        const ids = new Set(docsData.map((d) => d.id))
        for (const d of (pessoais as unknown as Doc[]) || []) {
          if (!ids.has(d.id)) docsData.push(d)
        }
      }

      setDocs(docsData)
      setClients(clientList)
      setProcessos((procs as ProcessoParaPasta[]) || [])
      if (lawyer) {
        setEstiloPeticao('moderno')
        setCorPeticao((lawyer as { cor_peticao?: string }).cor_peticao || '#1d4ed8')
      }
    } catch (err) {
      console.error('[documentos] load:', err)
      setDocs([])
    } finally {
      setLoading(false)
      const termoBusca = localStorage.getItem('marple_search')
      if (termoBusca) {
        setSearch(termoBusca)
        localStorage.removeItem('marple_search')
      }
    }
  }, [accessible, currentOffice?.id, listScope, selectedOfficeId])

  useEffect(() => {
    if (!scopeReady) return
    setLoading(true)
    void load()
  }, [load, scopeReady])

  const docAbrirId = searchParams.get('doc')
  const docAbertoPorUrl = useRef<string | null>(null)
  useEffect(() => {
    if (!docAbrirId || loading || docs.length === 0) return
    if (docAbertoPorUrl.current === docAbrirId) return
    const alvo = docs.find((d) => d.id === docAbrirId)
    if (alvo) {
      docAbertoPorUrl.current = docAbrirId
      void abrirDocumento(alvo)
    }
  }, [docAbrirId, docs, loading])

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300)
    return () => clearTimeout(timer)
  }, [search])

  async function excluirDoc(id: string, e: React.MouseEvent) {
    e.stopPropagation()
    if (!confirm('Tem certeza que deseja excluir este documento?')) return
    await supabase.from('documents').delete().eq('id', id)
    setDocs(prev => prev.filter(d => d.id !== id))
    if (selected?.id === id) setSelected(null)
    if (linkingDoc?.id === id) setLinkingDoc(null)
  }

  async function abrirDocumento(doc: Doc) {
    setSelected(doc)
    setSelectedTitle(doc.title || doc.agent_type || doc.type || 'Petição')
    setSelectedContent(doc.content || '')
    setLoadingDocContent(true)
    // Garante conteúdo completo (listagens às vezes vêm só com metadados).
    const { data, error } = await supabase
      .from('documents')
      .select('content, title, agent_type, client_id, client_name')
      .eq('id', doc.id)
      .maybeSingle()
    setLoadingDocContent(false)
    if (error || !data) return
    const full = { ...doc, ...data } as Doc
    setSelected(full)
    setSelectedTitle(full.title || full.agent_type || full.type || 'Petição')
    setSelectedContent(full.content || '')
    // LGPD: registra acesso a laudos / perícias / CNIS (soft-fail na API).
    const fd =
      full.form_data && typeof full.form_data === 'object'
        ? (full.form_data as Record<string, unknown>)
        : {}
    void fetch('/api/lgpd/acessos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        documentId: full.id,
        clientId: full.client_id || null,
        officeId: full.office_id || null,
        titulo: full.title,
        agentType: full.agent_type,
        nomeArquivo: typeof fd.file_name === 'string' ? fd.file_name : null,
        storagePath: typeof fd.storage_path === 'string' ? fd.storage_path : null,
        acao: 'visualizacao',
      }),
    }).catch(() => {})
  }

  function abrirVinculo(doc: Doc, e: React.MouseEvent) {
    e.stopPropagation()
    setLinkingDoc(doc)
    setLinkClientId(doc.client_id || '')
    setLinkManualName(doc.client_name || '')
  }

  async function salvarVinculo() {
    if (!linkingDoc) return
    const manual = linkManualName.trim()
    if (!linkClientId && !manual) {
      showToast('Selecione um cliente cadastrado ou informe o nome manual.')
      return
    }
    setSavingLink(true)
    const selectedClient = clients.find(c => c.id === linkClientId)
    const updates = {
      client_id: selectedClient?.id || null,
      client_name: selectedClient?.name || manual,
    }
    const { error } = await supabase.from('documents').update(updates).eq('id', linkingDoc.id)
    setSavingLink(false)
    if (error) {
      showToast('Erro ao vincular cliente.')
      return
    }
    setDocs(prev => prev.map(d => d.id === linkingDoc.id ? { ...d, ...updates } : d))
    if (selected?.id === linkingDoc.id) setSelected(prev => prev ? { ...prev, ...updates } : prev)
    setLinkingDoc(null)
  }

  const archivedClientIds = useMemo(
    () => new Set(clients.filter((c) => c.status === 'archived').map((c) => c.id)),
    [clients]
  )

  const clientsById = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients])

  const scopeMeta = listScopeOfficeIds(listScope, selectedOfficeId, accessible)
  const showOfficeBadge = scopeMeta.isAllMode

  const filtered = useMemo(() => {
    const term = debouncedSearch.trim().toLowerCase()
    const temBusca = term.length > 0
    const termDigits = term.replace(/\D/g, '')
    const scoped = filtrarPorEscritoriosSelecionados(docs, officeFilterIds)

    return scoped.filter((d) => {
      const doClienteArquivado = Boolean(d.client_id && archivedClientIds.has(d.client_id))
      // Lista do dia a dia: esconde docs de casos arquivados. Busca e a aba
      // Arquivados continuam encontrando.
      if (!temBusca && !mostrarArquivados && doClienteArquivado) return false
      if (!temBusca && mostrarArquivados && !doClienteArquivado) return false

      if (!temBusca) return true

      const cliente = d.client_id ? clientsById.get(d.client_id) : undefined
      const protocolo = extrairNumeroProtocoloDoc(d)
      const haystack = [
        d.client_name,
        cliente?.name,
        cliente?.cpf,
        formatarCpfExibicao(cliente?.cpf),
        protocolo,
        d.agent_type,
        d.type,
        d.title,
        d.id,
        showOfficeBadge ? rotuloEscritorio(d.office_id, accessible) : '',
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()

      if (haystack.includes(term)) return true
      if (termDigits.length >= 3) {
        const digitos = [
          cliente?.cpf,
          protocolo,
          d.numero_processo,
          d.protocolo,
        ]
          .filter(Boolean)
          .join('')
          .replace(/\D/g, '')
        if (digitos.includes(termDigits)) return true
      }
      return false
    })
  }, [
    docs,
    debouncedSearch,
    archivedClientIds,
    mostrarArquivados,
    clientsById,
    officeFilterIds,
    showOfficeBadge,
    accessible,
  ])

  const hasActiveSearch = debouncedSearch.trim().length > 0
  const isEmptyLibrary = docs.length === 0
  const isEmptySearch = !isEmptyLibrary && filtered.length === 0
  const docsExtracao = useMemo(
    () =>
      docs.filter(
        (d) =>
          d.agent_type === EXTRACAO_PDF_AGENT_TYPE ||
          Boolean(normalizarExtracao(d.extracao_json))
      ),
    [docs]
  )

  if (loading) return (
    <div className="min-h-[80vh] flex items-center justify-center">
      <div className="w-8 h-8 rounded-full border-2 animate-spin" style={{ borderColor: '#D4AF37', borderTopColor: 'transparent' }}/>
    </div>
  )

  return (
    <PageContainer
      title={<PageTitle icon={FileText} lead="Meus" accent="Documentos" />}
      subtitle="Organizados por cliente (CPF) e protocolo de processo"
      actions={
        <button
          type="button"
          onClick={() => {
            void runWithPeticaoGate(() => {
              router.push('/agentes')
            })
          }}
          className="btn-gold flex items-center gap-2 px-5 py-3 rounded-xl text-sm"
        >
          <Plus size={16}/> Novo Documento
        </button>
      }
    >

      <div className="mb-8">
        <ExtracaoPdfDocumento
          isLight={isLight}
          onConcluido={({ documentId, extracao, title }) => {
            setDocs((prev) => [
              {
                id: documentId,
                title,
                agent_type: EXTRACAO_PDF_AGENT_TYPE,
                content: extracao.resumo || '',
                created_at: new Date().toISOString(),
                extracao_json: extracao,
              },
              ...prev,
            ])
            setExtracaoSelecionada({ documentId, extracao, title })
          }}
        />
      </div>

      {docsExtracao.length > 0 && (
        <div className="mb-8">
          <h2 className="text-sm font-bold mb-3 flex items-center gap-2" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
            <FileSearch size={16} color="#D4AF37" /> PDFs com extração ({docsExtracao.length})
          </h2>
          <div className="space-y-2 mb-4">
            {docsExtracao.slice(0, 12).map((d, i) => {
              const extr = normalizarExtracao(d.extracao_json)
              return (
                <FadeUp key={`ex-${d.id}`} index={i}>
                  <GlassCard intensity={0.35} style={{ padding: 14 }}>
                    <div className="flex items-center gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium truncate" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
                          {formatarTituloDocumento(d.title) || 'PDF jurídico'}
                        </div>
                        <div className="text-xs mt-0.5" style={{ color: isLight ? '#5E5E5E' : '#888' }}>
                          {extr?.numero_processo ? `Proc. ${extr.numero_processo} · ` : ''}
                          {d.client_name ? `${formatarNome(d.client_name)} · ` : ''}
                          {new Date(d.created_at).toLocaleDateString('pt-BR')}
                          {!extr ? ' · aguardando extração' : ''}
                        </div>
                      </div>
                      {extr && (
                        <button
                          type="button"
                          onClick={() =>
                            setExtracaoSelecionada({
                              documentId: d.id,
                              extracao: extr,
                              title: d.title,
                              clientId: d.client_id,
                              clientName: d.client_name,
                            })
                          }
                          className="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors hover:bg-[rgba(212,175,55,0.08)]"
                          style={{ border: '1px solid rgba(212,175,55,0.3)', color: '#D4AF37' }}
                        >
                          Ver extração
                        </button>
                      )}
                    </div>
                  </GlassCard>
                </FadeUp>
              )
            })}
          </div>
          {extracaoSelecionada && (
            <ExtracaoPdfDocumento
              isLight={isLight}
              clientId={extracaoSelecionada.clientId}
              clientName={extracaoSelecionada.clientName}
              documentIdInicial={extracaoSelecionada.documentId}
              extracaoInicial={extracaoSelecionada.extracao}
            />
          )}
        </div>
      )}

      <div className="relative mb-6 max-w-xl w-full flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 min-w-0">
          <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2" style={{ color: '#666' }}/>
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar cliente, CPF ou processo"
            className="input-glass w-full pl-11 pr-10 text-sm min-w-0"
            style={{ height: 48 }} spellCheck={true} />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-lg transition-colors hover:bg-white/5"
              aria-label="Limpar busca"
            >
              <X size={14} style={{ color: '#888' }}/>
            </button>
          )}
        </div>
        <div className="flex gap-2 flex-shrink-0">
          {(['Ativos', 'Arquivados'] as const).map((aba) => {
            const ativo = (aba === 'Arquivados') === mostrarArquivados
            return (
              <button
                key={aba}
                type="button"
                onClick={() => setMostrarArquivados(aba === 'Arquivados')}
                className="px-4 py-2 rounded-full text-xs font-bold transition-all"
                style={{
                  background: ativo ? '#D4AF37' : 'rgba(255,255,255,0.04)',
                  color: ativo ? '#000' : '#888',
                  border: `1px solid ${ativo ? '#D4AF37' : 'rgba(255,255,255,0.08)'}`,
                }}
              >
                {aba}
              </button>
            )
          })}
        </div>
      </div>

      {hasActiveSearch && !isEmptySearch && (
        <p className="text-xs mb-4" style={{ color: isLight ? '#5E5E5E' : '#888' }}>
          {filtered.length} documento{filtered.length !== 1 ? 's' : ''} encontrado{filtered.length !== 1 ? 's' : ''}
        </p>
      )}

      <TabTransition tabKey={mostrarArquivados ? 'arquivados' : 'ativos'}>
      {isEmptyLibrary ? (
        <GlassCard intensity={0.3} style={{ padding: 48 }}>
          <div className="text-center">
            <FileText size={40} color="#333" className="mx-auto mb-3"/>
            <p className="mb-2" style={{ color: isLight ? '#5E5E5E' : undefined }}>Nenhum documento ainda</p>
            <button
              type="button"
              className="text-sm"
              style={{ color: '#D4AF37' }}
              onClick={() => {
                void runWithPeticaoGate(() => {
                  router.push('/agentes')
                })
              }}
            >
              Gerar primeira petição
            </button>
          </div>
        </GlassCard>
      ) : isEmptySearch ? (
        <GlassCard intensity={0.3} style={{ padding: 48 }}>
          <div className="text-center">
            <Search size={40} color="#333" className="mx-auto mb-3"/>
            <p className="mb-1 font-medium" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>Nenhum documento encontrado</p>
            <p className="text-sm mb-4" style={{ color: isLight ? '#5E5E5E' : '#888' }}>
              Nenhum resultado para &ldquo;{debouncedSearch.trim()}&rdquo;
            </p>
            <button
              type="button"
              onClick={() => setSearch('')}
              className="text-sm transition-colors hover:opacity-80"
              style={{ color: '#D4AF37' }}
            >
              Limpar busca
            </button>
          </div>
        </GlassCard>
      ) : (
        <PastasDocumentos
          documentos={filtered}
          clientes={clients}
          processos={processos}
          isLight={isLight}
          buscaAtiva={hasActiveSearch}
          emptyMessage="Nenhum documento nestas pastas"
          renderDocumento={(d) => {
            const hasLinkedClient = Boolean(d.client_id)
            const clientLabel = d.client_name
              ? formatarNome(d.client_name)
              : hasLinkedClient
                ? 'Cliente'
                : null
            const arquivado = Boolean(d.client_id && archivedClientIds.has(d.client_id))
            return (
              <GlassCard intensity={0.6} style={{ padding: 16 }}>
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(212,175,55,0.12)' }}>
                    <FileText size={18} color="#D4AF37"/>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>{docTypeLabel(d as Doc)}</div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                      {clientLabel ? (
                        <span className="inline-flex items-center gap-1 text-xs" style={{ color: isLight ? '#1E1E1E' : '#ddd' }}>
                          <User size={11} style={{ color: '#D4AF37' }}/>
                          {clientLabel}
                        </span>
                      ) : null}
                      {arquivado && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-medium" style={{ background: 'rgba(136,136,136,0.15)', color: '#888' }}>
                          Arquivado
                        </span>
                      )}
                      {!hasLinkedClient && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-medium" style={{ background: 'rgba(245,158,11,0.12)', color: '#F59E0B', border: '1px solid rgba(245,158,11,0.25)' }}>
                          Sem cliente vinculado
                        </span>
                      )}
                      <span className="text-xs" style={{ color: isLight ? '#5E5E5E' : '#888' }}>
                        · {d.agent_type || d.type || 'Petição'} · {new Date(d.created_at).toLocaleDateString('pt-BR')}
                      </span>
                    </div>
                  </div>
                  {!hasLinkedClient && (
                    <button
                      onClick={(e) => abrirVinculo(d as Doc, e)}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium transition-all hover:bg-[rgba(212,175,55,0.08)]"
                      style={{ border: '1px solid rgba(212,175,55,0.3)', color: '#D4AF37' }}
                      title="Vincular cliente"
                    >
                      <Link2 size={14}/>
                    </button>
                  )}
                  <button onClick={() => void abrirDocumento(d as Doc)} className="px-3 py-1.5 rounded-lg text-xs font-medium transition-all hover:bg-white/5" style={{ border: '1px solid rgba(212,175,55,0.3)', color: '#D4AF37' }}>
                    <Eye size={14}/>
                  </button>
                  <button onClick={(e) => excluirDoc(d.id, e)} className="px-3 py-1.5 rounded-lg text-xs font-medium transition-all hover:bg-red-500/10" style={{ border: '1px solid rgba(239,68,68,0.3)', color: '#EF4444' }}>
                    <Trash2 size={14}/>
                  </button>
                </div>
              </GlassCard>
            )
          }}
        />
      )}
      </TabTransition>

      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
          style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(8px)' }}
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-6xl max-h-[92vh] overflow-auto rounded-2xl p-4 sm:p-6"
            style={{
              background: isLight ? '#FFFFFF' : '#0A0A0A',
              border: '1px solid rgba(212,175,55,0.2)',
            }}
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-2">
              <div className="min-w-0">
                <p className="text-xs" style={{ color: '#888' }}>
                  {selected.client_name
                    ? `Cliente: ${formatarNome(selected.client_name)}`
                    : 'Sem cliente vinculado'}
                  {!selected.client_id && selected.client_name ? ' (nome manual)' : ''}
                  {' · '}
                  {selected.agent_type || selected.type || 'Petição'}
                </p>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                {!selected.client_id && (
                  <button
                    onClick={() => { setLinkingDoc(selected); setLinkClientId(''); setLinkManualName(selected.client_name || '') }}
                    className="text-xs px-3 py-1.5 rounded-lg"
                    style={{ border: '1px solid rgba(212,175,55,0.3)', color: '#D4AF37' }}
                  >
                    Vincular cliente
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium"
                  style={{ border: '1px solid rgba(255,255,255,0.12)', color: '#888' }}
                >
                  Fechar
                </button>
              </div>
            </div>

            {loadingDocContent ? (
              <div className="py-16 flex items-center justify-center">
                <div className="w-8 h-8 rounded-full border-2 animate-spin" style={{ borderColor: '#D4AF37', borderTopColor: 'transparent' }} />
              </div>
            ) : (
              <PeticaoEditorComPreview
                text={selectedContent}
                onChange={setSelectedContent}
                fileName={selectedTitle}
                onFileNameChange={setSelectedTitle}
                estilo={estiloPeticao}
                editable
                isLight={isLight}
                corPeticao={corPeticao}
                agentType={selected.agent_type || null}
                clientId={selected.client_id || null}
                clientName={selected.client_name || null}
                documentId={selected.id}
                layoutMode="split"
                formSnapshot={selected.form_data || null}
                formData={
                  selected.form_data
                    ? Object.fromEntries(
                        Object.entries(selected.form_data)
                          .filter(([, v]) => v != null && (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean'))
                          .map(([k, v]) => [k, String(v)]),
                      )
                    : null
                }
                onSaved={({ title, content }) => {
                  setDocs(prev =>
                    prev.map(d =>
                      d.id === selected.id ? { ...d, title, content } : d,
                    ),
                  )
                  setSelected(prev => (prev ? { ...prev, title, content } : prev))
                }}
              />
            )}
          </div>
        </div>
      )}

      {linkingDoc && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.85)' }} onClick={() => setLinkingDoc(null)}>
          <div className="w-full max-w-md rounded-2xl p-6" style={{ background: '#0A0A0A', border: '1px solid rgba(212,175,55,0.25)' }} onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-bold mb-1" style={{ color: '#fff' }}>Vincular cliente</h3>
            <p className="text-xs mb-4" style={{ color: '#888' }}>{docTypeLabel(linkingDoc)}</p>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: '#bbb' }}>Cliente cadastrado</label>
                <ClienteCombobox
                  value={linkClientId}
                  onChange={(id, cliente) => {
                    setLinkClientId(id)
                    if (cliente?.name) setLinkManualName(cliente.name)
                    else if (!id) setLinkManualName('')
                  }}
                  isLight={isLight}
                  allowNone
                  noneLabel="Selecionar cliente..."
                  allowCreate
                  className="input-glass w-full text-sm"
                  style={{ height: 44 }}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: '#bbb' }}>Ou nome manual (sem cadastro)</label>
                <input
                  value={linkManualName}
                  onChange={e => setLinkManualName(e.target.value)}
                  placeholder="Nome do cliente"
                  className="input-glass w-full px-3 text-sm"
                  style={{ height: 44 }}
                  disabled={Boolean(linkClientId)} spellCheck={true} />
              </div>
              <div className="flex gap-2 pt-2">
                <button type="button" onClick={() => setLinkingDoc(null)} className="flex-1 py-2.5 rounded-xl text-sm" style={{ border: '1px solid rgba(255,255,255,0.1)', color: '#888' }}>
                  Cancelar
                </button>
                <button type="button" onClick={salvarVinculo} disabled={savingLink} className="btn-gold flex-1 py-2.5 rounded-xl text-sm font-bold">
                  {savingLink ? 'Salvando...' : 'Salvar vínculo'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </PageContainer>
  )
}
