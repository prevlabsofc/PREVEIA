'use client'
import { showToast } from '@/lib/ui/toast'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { FileText, Search, Eye, Plus, Trash2, X, Link2, FileSearch, Maximize2 } from 'lucide-react'
import { FadeUp } from '@/components/motion/Stagger'
import { TabTransition } from '@/components/motion/TabTransition'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEscapeKey } from '@/lib/use-escape-key'
import { usePeticaoGate } from '@/components/peticao/PeticaoGateProvider'
import { GlassCard } from '@/components/GlassCard'
import { ClienteCombobox } from '@/components/clientes/ClienteCombobox'
import { PageContainer } from '@/components/layout/PageContainer'
import { ContentAreaLoading } from '@/components/layout/ContentAreaLoading'
import { PageTitle } from '@/components/ui/PageTitle'
import { MarpleModalPortal } from '@/components/ui/MarpleModalPortal'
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

/** Página inicial / “carregar mais” — evita payload pesado no mobile. */
const DOCS_PAGE_SIZE = 20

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
  is_exemplo?: boolean | null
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
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMoreDocs, setHasMoreDocs] = useState(false)
  const [docsOffset, setDocsOffset] = useState(0)
  const [listScope, setListScope] = useState<ListScopeMode>('current')
  const [officeFilterIds, setOfficeFilterIds] = useState<string[]>([])
  const [scopeReady, setScopeReady] = useState(false)
  const loadTimingRef = useRef<{ t0: number } | null>(null)

  useEffect(() => {
    setListScope(readListScope())
    setScopeReady(true)
  }, [])
  const [selected, setSelected] = useState<Doc | null>(null)
  const [linkingDoc, setLinkingDoc] = useState<Doc | null>(null)

  useEscapeKey(Boolean(selected) && !linkingDoc, () => {
    // Esc sai da tela cheia do editor antes de fechar o modal
    if (document.querySelector('[data-editor-fullscreen="true"]')) return
    setSelected(null)
  })
  useEscapeKey(Boolean(linkingDoc), () => setLinkingDoc(null))

  useEffect(() => {
    if (!selected) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [selected])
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

  // Sem form_data na listagem (JSON pesado) — carrega só ao abrir o doc.
  const DOCS_LIST_COLS =
    'id, title, agent_type, client_id, client_name, created_at, processo_id, numero_processo, protocolo, extracao_json, office_id, lawyer_id, status, is_exemplo' as const
  const DOCS_LIST_COLS_SAFE =
    'id, title, agent_type, client_id, client_name, created_at, office_id, lawyer_id, status, is_exemplo' as const

  function applyOfficeLawyerFilters<
    Q extends {
      eq: (col: string, val: string) => Q
      in: (col: string, val: string[]) => Q
    },
  >(
    q: Q,
    opts: {
      officeIds: string[]
      lawyerIds: string[]
      onlyOwn: boolean
      uid: string
    },
  ): Q {
    let next = q
    if (opts.officeIds.length === 1) next = next.eq('office_id', opts.officeIds[0])
    else if (opts.officeIds.length > 1) next = next.in('office_id', opts.officeIds)
    else next = next.in('lawyer_id', opts.lawyerIds)
    if (opts.onlyOwn) next = next.eq('lawyer_id', opts.uid)
    return next
  }

  const load = useCallback(async (opts?: { append?: boolean; offset?: number }) => {
    const append = Boolean(opts?.append)
    const offset = opts?.offset ?? 0
    const t0 = performance.now()
    loadTimingRef.current = { t0 }
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const scope = listScopeOfficeIds(listScope, selectedOfficeId, accessible)
      // Filtro multi-escritório no servidor (não só no client).
      const officeIdsForQuery =
        officeFilterIds.length > 0 ? officeFilterIds : scope.officeIds
      const officeForPerms = officeIdsForQuery[0] || currentOffice?.id || null

      const [perms, membros] = await Promise.all([
        carregarPermissoesUsuario(supabase, user.id, officeForPerms),
        carregarMembrosEscritorio(
          supabase,
          user.id,
          officeIdsForQuery.length ? officeIdsForQuery : undefined,
        ),
      ])
      const onlyOwn = !usuarioPode(perms, 'view_all_clients')
      const memberIds = membros.map((m) => m.id)
      const uid = user.id
      const lawyerIds = memberIds.length ? memberIds : [uid]
      const scopeOpts = { officeIds: officeIdsForQuery, lawyerIds, onlyOwn, uid }

      // Causa do descompasso com o dashboard: dashboard_resumo (SECURITY DEFINER)
      // conta docs do escritório E pessoais (office_id null); a listagem filtrava só
      // por office_id no escopo "current" (includePersonal=false) e, se o SELECT
      // quebrava por coluna opcional, ficava vazio sem fallback — daí "Nenhum
      // documento" com o card mostrando 2 petições (ex.: rascunhos do cliente exemplo).
      // Sem type/file_url/mime_type/qualidade_pendente/content/form_data (sob demanda).

      let clientsQuery = supabase.from('clients').select('id, name, cpf, status, office_id')
      clientsQuery = applyOfficeLawyerFilters(clientsQuery, scopeOpts)

      let docsQuery = supabase
        .from('documents')
        .select(DOCS_LIST_COLS)
        .order('created_at', { ascending: false })
        .range(offset, offset + DOCS_PAGE_SIZE - 1)
      docsQuery = applyOfficeLawyerFilters(docsQuery, scopeOpts)

      let procsQuery = supabase
        .from('processos')
        .select('id, numero, tribunal, cliente_id, office_id')
        .limit(DOCS_PAGE_SIZE * 2)
      procsQuery = applyOfficeLawyerFilters(procsQuery, scopeOpts)

      const pessoaisPromise =
        !append && officeIdsForQuery.length > 0
          ? supabase
              .from('documents')
              .select(DOCS_LIST_COLS)
              .is('office_id', null)
              .eq('lawyer_id', uid)
              .order('created_at', { ascending: false })
              .limit(DOCS_PAGE_SIZE)
          : Promise.resolve({ data: null as unknown, error: null })

      // Clientes + docs + processos + pessoais + cor em paralelo (antes: waterfall).
      const [clientsRes, docsFirst, procsRes, pessoaisRes, lawyerRes] = await Promise.all([
        append ? Promise.resolve({ data: null }) : clientsQuery.order('name').limit(300),
        docsQuery,
        append ? Promise.resolve({ data: null }) : procsQuery,
        pessoaisPromise,
        append
          ? Promise.resolve({ data: null })
          : supabase.from('lawyers').select('cor_peticao').eq('id', uid).maybeSingle(),
      ])

      let clientList: Client[] = []
      if (!append) {
        try {
          clientList = ((clientsRes.data as Array<{ id: string; name?: string | null; nome?: string | null; cpf?: string | null; status?: string | null }>) || []).map((c) => ({
            id: c.id,
            name: c.name || c.nome || '',
            cpf: c.cpf ?? undefined,
            status: c.status ?? null,
          }))
          if (scope.includePersonal) {
            const { data: pessoais } = await supabase
              .from('clients')
              .select('id, name, cpf, status, office_id')
              .is('office_id', null)
              .eq('lawyer_id', user.id)
              .limit(100)
            const ids = new Set(clientList.map((c) => c.id))
            for (const c of pessoais || []) {
              if (!ids.has(c.id)) {
                clientList.push({
                  id: c.id,
                  name: c.name || '',
                  cpf: c.cpf ?? undefined,
                  status: c.status ?? null,
                })
              }
            }
          }
        } catch {
          clientList = []
        }
      }

      let docsData: Doc[] = []
      {
        const first = docsFirst as { data: unknown; error?: { message?: string } | null }
        if (first.error) {
          if (isUndefinedColumnError(first.error)) {
            logUndefinedColumnOnce('documentos.documents', first.error)
            let retryQ = supabase
              .from('documents')
              .select(DOCS_LIST_COLS_SAFE)
              .order('created_at', { ascending: false })
              .range(offset, offset + DOCS_PAGE_SIZE - 1)
            retryQ = applyOfficeLawyerFilters(retryQ, {
              ...scopeOpts,
              lawyerIds: memberIds.length ? memberIds : [uid],
            })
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

      const pageLen = docsData.length
      setHasMoreDocs(pageLen >= DOCS_PAGE_SIZE)
      setDocsOffset(offset + pageLen)

      if (!append) {
        const pessoaisDocs = (pessoaisRes as { data?: unknown }).data
        if (pessoaisDocs) {
          const ids = new Set(docsData.map((d) => d.id))
          for (const d of (pessoaisDocs as Doc[]) || []) {
            if (!ids.has(d.id)) docsData.push(d)
          }
        }
        docsData.sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
        )
        setDocs(docsData)
        setClients(clientList)
        setProcessos(((procsRes as { data?: ProcessoParaPasta[] | null }).data) || [])
        const lawyer = (lawyerRes as { data?: { cor_peticao?: string } | null }).data
        if (lawyer) {
          setEstiloPeticao('moderno')
          setCorPeticao(lawyer.cor_peticao || '#1d4ed8')
        }
      } else {
        setDocs((prev) => {
          const ids = new Set(prev.map((d) => d.id))
          const merged = [...prev]
          for (const d of docsData) {
            if (!ids.has(d.id)) merged.push(d)
          }
          return merged
        })
      }

      const ms = Math.round(performance.now() - t0)
      console.info(
        `[documentos] load ${append ? 'append' : 'initial'}: ${ms}ms · ${docsData.length} docs · offset=${offset}`,
      )
    } catch (err) {
      console.error('[documentos] load:', err)
      if (!append) setDocs([])
    } finally {
      setLoading(false)
      setLoadingMore(false)
      const termoBusca = localStorage.getItem('marple_search')
      if (termoBusca) {
        setSearch(termoBusca)
        localStorage.removeItem('marple_search')
      }
    }
  }, [accessible, currentOffice?.id, listScope, officeFilterIds, selectedOfficeId])

  useEffect(() => {
    if (!scopeReady) return
    setLoading(true)
    setDocsOffset(0)
    setHasMoreDocs(false)
    void load({ append: false, offset: 0 })
  }, [load, scopeReady])

  const carregarMaisDocs = useCallback(() => {
    if (loadingMore || !hasMoreDocs) return
    setLoadingMore(true)
    void load({ append: true, offset: docsOffset })
  }, [docsOffset, hasMoreDocs, load, loadingMore])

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
      .select('content, title, agent_type, client_id, client_name, form_data')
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

  if (loading) return <ContentAreaLoading label="Carregando documentos" />

  return (
    <PageContainer
      title={
        <PageTitle
          icon={FileText}
          lead="Meus"
          accent="Documentos"
          iconSize={18}
        />
      }
      titleClassName="text-lg md:text-xl"
      subtitle="Organizados por cliente (CPF) e protocolo de processo"
      actions={
        <button
          type="button"
          onClick={() => {
            void runWithPeticaoGate(() => {
              router.push('/agentes')
            })
          }}
          className="btn-gold flex items-center gap-2 px-4 py-2 rounded-xl text-sm"
        >
          <Plus size={16}/> Novo Documento
        </button>
      }
    >

      <div className="mb-4">
        <ExtracaoPdfDocumento
          isLight={isLight}
          compacto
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
            const ehExemplo =
              Boolean((d as Doc).is_exemplo) ||
              /^\[exemplo\]/i.test(String(d.title || '').trim())
            return (
              <div
                className="flex items-center gap-2 px-2.5 min-h-[40px] rounded-lg"
                style={{
                  background: isLight ? 'rgba(0,0,0,0.02)' : 'rgba(255,255,255,0.03)',
                  border: '1px solid rgba(255,255,255,0.06)',
                }}
              >
                <FileText size={14} color="#D4AF37" className="flex-shrink-0" />
                <div className="flex-1 min-w-0 flex items-center gap-2 overflow-hidden">
                  <span
                    className="text-sm font-medium truncate"
                    style={{ color: isLight ? '#1E1E1E' : '#fff' }}
                  >
                    {docTypeLabel(d as Doc)}
                  </span>
                  <span className="text-[11px] truncate flex-shrink-0" style={{ color: isLight ? '#5E5E5E' : '#888' }}>
                    {d.agent_type || d.type || 'Petição'}
                    {' · '}
                    {new Date(d.created_at).toLocaleDateString('pt-BR')}
                    {ehExemplo ? ' · Exemplo' : ''}
                    {arquivado ? ' · Arquivado' : ''}
                    {!hasLinkedClient ? ' · Sem cliente' : clientLabel ? ` · ${clientLabel}` : ''}
                  </span>
                </div>
                {!hasLinkedClient && (
                  <button
                    type="button"
                    onClick={(e) => abrirVinculo(d as Doc, e)}
                    className="p-1.5 rounded-md flex-shrink-0 hover:bg-[rgba(212,175,55,0.08)]"
                    style={{ color: '#D4AF37' }}
                    title="Vincular cliente"
                  >
                    <Link2 size={14} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => router.push(`/documentos/${d.id}`)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold flex-shrink-0 hover:opacity-90"
                  style={{ background: '#D4AF37', color: '#18213A' }}
                  title="Abrir em tela cheia"
                  data-testid="btn-abrir-documento"
                >
                  <Maximize2 size={13} />
                  Abrir
                </button>
                <button
                  type="button"
                  onClick={() => void abrirDocumento(d as Doc)}
                  className="p-1.5 rounded-md flex-shrink-0 hover:bg-white/5"
                  style={{ color: '#D4AF37' }}
                  title="Prévia rápida"
                >
                  <Eye size={14} />
                </button>
                <button
                  type="button"
                  onClick={(e) => excluirDoc(d.id, e)}
                  className="p-1.5 rounded-md flex-shrink-0 hover:bg-red-500/10"
                  style={{ color: '#EF4444' }}
                  title="Excluir"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            )
          }}
        />
      )}
      </TabTransition>

      {hasMoreDocs && !isEmptyLibrary && !isEmptySearch && (
        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={carregarMaisDocs}
            disabled={loadingMore}
            className="px-5 py-2.5 rounded-xl text-sm font-medium transition-colors hover:bg-[rgba(212,175,55,0.08)] disabled:opacity-50"
            style={{ border: '1px solid rgba(212,175,55,0.35)', color: '#D4AF37' }}
          >
            {loadingMore ? 'Carregando…' : 'Carregar mais'}
          </button>
        </div>
      )}

      <MarpleModalPortal open={Boolean(selected)}>
        {selected ? (
          <div
            className="fixed inset-0 z-[200] flex items-center justify-center overflow-hidden p-2 sm:p-[2.5vh]"
            style={{
              height: '100dvh',
              background: 'rgba(0,0,0,0.8)',
              backdropFilter: 'blur(8px)',
            }}
            data-modal-open="true"
            onClick={() => setSelected(null)}
            role="presentation"
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Documento"
              className="flex w-[95vw] max-w-[95vw] flex-col overflow-hidden rounded-2xl"
              style={{
                height: '95dvh',
                maxHeight: '95dvh',
                background: isLight ? '#FFFFFF' : '#0A0A0A',
                border: '1px solid rgba(212,175,55,0.2)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="flex flex-shrink-0 items-start justify-between gap-3 border-b px-4 py-3 sm:px-5"
                style={{
                  borderColor: isLight ? '#EDEDED' : 'rgba(255,255,255,0.08)',
                }}
              >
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
                <div className="flex flex-shrink-0 flex-wrap items-center justify-end gap-2">
                  {!selected.client_id && (
                    <button
                      type="button"
                      onClick={() => {
                        setLinkingDoc(selected)
                        setLinkClientId('')
                        setLinkManualName(selected.client_name || '')
                      }}
                      className="rounded-lg px-3 py-1.5 text-xs"
                      style={{ border: '1px solid rgba(212,175,55,0.3)', color: '#D4AF37' }}
                    >
                      Vincular cliente
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const id = selected.id
                      setSelected(null)
                      router.push(`/documentos/${id}`)
                    }}
                    className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold shadow-sm"
                    style={{ background: '#D4AF37', color: '#18213A' }}
                    title="Abrir em tela cheia"
                    data-testid="btn-tela-cheia-modal"
                  >
                    <Maximize2 size={16} />
                    Abrir em tela cheia
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    className="rounded-lg px-3 py-1.5 text-xs font-medium"
                    style={{ border: '1px solid rgba(255,255,255,0.12)', color: '#888' }}
                  >
                    Fechar
                  </button>
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-hidden px-3 pb-3 pt-2 sm:px-4">
                {loadingDocContent ? (
                  <div className="flex h-full items-center justify-center py-16">
                    <div
                      className="h-8 w-8 animate-spin rounded-full border-2"
                      style={{ borderColor: '#D4AF37', borderTopColor: 'transparent' }}
                    />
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
                    fillHeight
                    formSnapshot={selected.form_data || null}
                    formData={
                      selected.form_data
                        ? Object.fromEntries(
                            Object.entries(selected.form_data)
                              .filter(
                                ([, v]) =>
                                  v != null &&
                                  (typeof v === 'string' ||
                                    typeof v === 'number' ||
                                    typeof v === 'boolean'),
                              )
                              .map(([k, v]) => [k, String(v)]),
                          )
                        : null
                    }
                    onSaved={({ title, content }) => {
                      setDocs((prev) =>
                        prev.map((d) =>
                          d.id === selected.id ? { ...d, title, content } : d,
                        ),
                      )
                      setSelected((prev) =>
                        prev ? { ...prev, title, content } : prev,
                      )
                    }}
                  />
                )}
              </div>
            </div>
          </div>
        ) : null}
      </MarpleModalPortal>

      {linkingDoc && (
        <div
          className="marple-modal-overlay"
          data-modal-open="true"
          style={{ background: 'rgba(0,0,0,0.85)' }}
          onClick={() => setLinkingDoc(null)}
        >
          <div className="marple-modal-shell w-full max-w-md rounded-2xl p-6" style={{ background: '#0A0A0A', border: '1px solid rgba(212,175,55,0.25)', maxHeight: 'min(90vh, calc(100dvh - 24px))' }} onClick={e => e.stopPropagation()}>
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
