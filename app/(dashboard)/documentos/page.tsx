'use client'
import { showToast } from '@/lib/ui/toast'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { FileText, Search, Plus, X, FileSearch } from 'lucide-react'
import { FadeUp } from '@/components/motion/Stagger'
import { TabTransition } from '@/components/motion/TabTransition'
import { useRouter, useSearchParams, usePathname } from 'next/navigation'
import { useEscapeKey } from '@/lib/use-escape-key'
import { usePeticaoGate } from '@/components/peticao/PeticaoGateProvider'
import { GlassCard } from '@/components/GlassCard'
import { ClienteCombobox } from '@/components/clientes/ClienteCombobox'
import { PageContainer } from '@/components/layout/PageContainer'
import { ContentAreaLoading } from '@/components/layout/ContentAreaLoading'
import { PageTitle } from '@/components/ui/PageTitle'
import { PastasDocumentos } from '@/components/documentos/PastasDocumentos'
import { DocListRow } from '@/components/documentos/DocListRow'
import { DocumentoResumoModal } from '@/components/documentos/DocumentoResumoModal'
import { ExtracaoPdfDocumento } from '@/components/documentos/ExtracaoPdfDocumento'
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
import {
  listScopeOfficeIds,
  readListScope,
  rotuloEscritorio,
  type ListScopeMode,
} from '@/lib/office-scope'
import { filtrarPorEscritoriosSelecionados } from '@/lib/clients-scope'
import { carregarPermissoesUsuario, usuarioPode } from '@/lib/permissions/office-roles'
import type { Database } from '@/lib/supabase/database.types'
import {
  isUndefinedColumnError,
  logUndefinedColumnOnce,
} from '@/lib/supabase/query-errors'
import {
  buildDocsListSearch,
  clearDocsListScroll,
  logDocsPerf,
  parseDocsListQuery,
  readDocsListScroll,
  saveDocsListReturnPath,
  saveDocsListScroll,
} from '@/lib/documentos-lista-url'

const supabase = createBrowserClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)

/** Página inicial / “carregar mais” — evita payload pesado no mobile. */
const DOCS_PAGE_SIZE = 20

interface Client {
  id: string
  name: string
  cpf?: string
  status?: string | null
}

/** Metadados da lista — sem content / form_data / extracao_json / .docx. */
interface Doc {
  id: string
  title?: string
  type?: string
  agent_type?: string
  client_id?: string | null
  client_name?: string | null
  created_at: string
  updated_at?: string | null
  status?: string | null
  processo_id?: string | null
  numero_processo?: string | null
  protocolo?: string | null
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
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { runWithPeticaoGate } = usePeticaoGate()
  const { accessible, selectedOfficeId, currentOffice } = useOfficeScope()
  const initialQuery = useMemo(() => parseDocsListQuery(searchParams), [searchParams])
  const [docs, setDocs] = useState<Doc[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [processos, setProcessos] = useState<ProcessoParaPasta[]>([])
  const [search, setSearch] = useState(initialQuery.q)
  const [debouncedSearch, setDebouncedSearch] = useState(initialQuery.q)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMoreDocs, setHasMoreDocs] = useState(false)
  /** Cursor: created_at do último item (paginação por ordenação). */
  const [docsCursor, setDocsCursor] = useState<string | null>(null)
  const [listScope, setListScope] = useState<ListScopeMode>('current')
  const [officeFilterIds, setOfficeFilterIds] = useState<string[]>([])
  const [scopeReady, setScopeReady] = useState(false)
  const urlSyncReady = useRef(false)
  const prefetchedIds = useRef<Set<string>>(new Set())

  useEffect(() => {
    setListScope(readListScope())
    setScopeReady(true)
  }, [])
  const [linkingDoc, setLinkingDoc] = useState<Doc | null>(null)
  const [resumoDoc, setResumoDoc] = useState<Doc | null>(null)

  useEscapeKey(Boolean(linkingDoc), () => setLinkingDoc(null))
  useEscapeKey(Boolean(resumoDoc) && !linkingDoc, () => setResumoDoc(null))
  const [linkClientId, setLinkClientId] = useState('')
  const [linkManualName, setLinkManualName] = useState('')
  const [savingLink, setSavingLink] = useState(false)
  const [mostrarArquivados, setMostrarArquivados] = useState(initialQuery.arquivados)
  const [extracaoSelecionada, setExtracaoSelecionada] = useState<{
    documentId: string
    extracao: ExtracaoDocumentoPdf
    title?: string | null
    clientId?: string | null
    clientName?: string | null
  } | null>(null)
  const [docsExtracaoMeta, setDocsExtracaoMeta] = useState<
    Array<{
      id: string
      title?: string | null
      client_id?: string | null
      client_name?: string | null
      created_at: string
      tem_extracao: boolean
    }>
  >([])

  const [isLight, setIsLight] = useState(false)
  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  // Só metadados — sem content, form_data, extracao_json, file_url.
  // Sem updated_at no SELECT até a migration 20270351 (produção: coluna inexistente → 400).
  // Ordenação/cursor usam created_at (fallback estável).
  const DOCS_LIST_COLS =
    'id, title, agent_type, client_id, client_name, created_at, processo_id, numero_processo, protocolo, office_id, lawyer_id, status, is_exemplo' as const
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

  const load = useCallback(async (opts?: { append?: boolean; cursor?: string | null }) => {
    const append = Boolean(opts?.append)
    const cursor = opts?.cursor ?? null
    const t0 = performance.now()
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const scope = listScopeOfficeIds(listScope, selectedOfficeId, accessible)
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

      let clientsQuery = supabase.from('clients').select('id, name, cpf, status, office_id')
      clientsQuery = applyOfficeLawyerFilters(clientsQuery, scopeOpts)

      let docsQuery = supabase
        .from('documents')
        .select(DOCS_LIST_COLS)
        .order('created_at', { ascending: false })
        .limit(DOCS_PAGE_SIZE)
      docsQuery = applyOfficeLawyerFilters(docsQuery, scopeOpts)
      if (cursor) docsQuery = docsQuery.lt('created_at', cursor)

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

      const pessoaisClientsPromise =
        !append && scope.includePersonal
          ? supabase
              .from('clients')
              .select('id, name, cpf, status, office_id')
              .is('office_id', null)
              .eq('lawyer_id', user.id)
              .limit(100)
          : Promise.resolve({ data: null as unknown })

      // Extração PDF: só metadados (sem extracao_json) — JSON sob demanda no clique.
      const extracaoMetaPromise =
        !append
          ? (() => {
              let q = supabase
                .from('documents')
                .select('id, title, client_id, client_name, created_at')
                .eq('agent_type', EXTRACAO_PDF_AGENT_TYPE)
                .order('created_at', { ascending: false })
                .limit(12)
              q = applyOfficeLawyerFilters(q, scopeOpts)
              return q
            })()
          : Promise.resolve({ data: null as unknown, error: null })

      const [
        clientsRes,
        docsFirst,
        procsRes,
        pessoaisRes,
        pessoaisClientsRes,
        extracaoRes,
      ] = await Promise.all([
        append ? Promise.resolve({ data: null }) : clientsQuery.order('name').limit(300),
        docsQuery,
        append ? Promise.resolve({ data: null }) : procsQuery,
        pessoaisPromise,
        pessoaisClientsPromise,
        extracaoMetaPromise,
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
          const pessoaisCli = (pessoaisClientsRes as { data?: Array<{ id: string; name?: string | null; cpf?: string | null; status?: string | null }> | null }).data
          if (pessoaisCli) {
            const ids = new Set(clientList.map((c) => c.id))
            for (const c of pessoaisCli) {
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
              .limit(DOCS_PAGE_SIZE)
            retryQ = applyOfficeLawyerFilters(retryQ, {
              ...scopeOpts,
              lawyerIds: memberIds.length ? memberIds : [uid],
            })
            if (cursor) retryQ = retryQ.lt('created_at', cursor)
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

      // Pessoais entram só na 1ª tela, sem inflar o cursor da listagem principal.
      let pageForCursor = docsData
      if (!append) {
        let pessoaisDocs: Doc[] = []
        {
          const pr = pessoaisRes as {
            data?: unknown
            error?: { message?: string } | null
          }
          if (pr.error) {
            if (isUndefinedColumnError(pr.error)) {
              logUndefinedColumnOnce('documentos.documents.pessoais', pr.error)
              const retryP = await supabase
                .from('documents')
                .select(DOCS_LIST_COLS_SAFE)
                .is('office_id', null)
                .eq('lawyer_id', uid)
                .order('created_at', { ascending: false })
                .limit(DOCS_PAGE_SIZE)
              if (retryP.error) {
                console.error(
                  '[documentos] pessoais fallback:',
                  retryP.error.message,
                )
              } else {
                pessoaisDocs = (retryP.data as unknown as Doc[]) || []
              }
            } else {
              console.error('[documentos] pessoais:', pr.error.message)
            }
          } else if (pr.data) {
            pessoaisDocs = (pr.data as Doc[]) || []
          }
        }
        if (pessoaisDocs.length) {
          const ids = new Set(docsData.map((d) => d.id))
          for (const d of pessoaisDocs) {
            if (!ids.has(d.id)) docsData.push(d)
          }
        }
        // Mais recente primeiro: updated_at quando vier do banco; senão created_at.
        docsData.sort((a, b) => {
          const tb = new Date(b.updated_at || b.created_at).getTime()
          const ta = new Date(a.updated_at || a.created_at).getTime()
          return tb - ta
        })
        // Cursor segue a página do escritório (não o merge).
        const lastMain = pageForCursor[pageForCursor.length - 1]
        setHasMoreDocs(pageForCursor.length >= DOCS_PAGE_SIZE)
        setDocsCursor(lastMain?.created_at ?? null)
        setDocs(docsData)
        setClients(clientList)
        setProcessos(((procsRes as { data?: ProcessoParaPasta[] | null }).data) || [])

        const extrRows = (extracaoRes as {
          data?: Array<{
            id: string
            title?: string | null
            client_id?: string | null
            client_name?: string | null
            created_at: string
          }> | null
        }).data
        if (extrRows) {
          setDocsExtracaoMeta(
            extrRows.map((d) => ({
              id: d.id,
              title: d.title,
              client_id: d.client_id,
              client_name: d.client_name,
              created_at: d.created_at,
              tem_extracao: true,
            })),
          )
        } else {
          setDocsExtracaoMeta([])
        }
      } else {
        const last = docsData[docsData.length - 1]
        setHasMoreDocs(docsData.length >= DOCS_PAGE_SIZE)
        setDocsCursor(last?.created_at ?? null)
        setDocs((prev) => {
          const ids = new Set(prev.map((d) => d.id))
          const merged = [...prev]
          for (const d of docsData) {
            if (!ids.has(d.id)) merged.push(d)
          }
          return merged
        })
      }

      logDocsPerf(
        append ? 'load append' : 'load initial',
        performance.now() - t0,
        `${docsData.length} docs`,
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
    setDocsCursor(null)
    setHasMoreDocs(false)
    void load({ append: false, cursor: null })
  }, [load, scopeReady])

  const carregarMaisDocs = useCallback(() => {
    if (loadingMore || !hasMoreDocs || !docsCursor) return
    setLoadingMore(true)
    void load({ append: true, cursor: docsCursor })
  }, [docsCursor, hasMoreDocs, load, loadingMore])

  // Sync busca/arquivados → query string (voltar do navegador restaura filtros).
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300)
    return () => clearTimeout(timer)
  }, [search])

  useEffect(() => {
    if (!urlSyncReady.current) {
      urlSyncReady.current = true
      return
    }
    const next = buildDocsListSearch({
      q: debouncedSearch,
      arquivados: mostrarArquivados,
    })
    const current = searchParams.toString()
      ? `?${searchParams.toString()}`
      : ''
    if (next === current) return
    // Remove ?doc= legado; lista não abre modal.
    router.replace(`${pathname}${next}`, { scroll: false })
  }, [debouncedSearch, mostrarArquivados, pathname, router, searchParams])

  // Legado ?doc=id → rota própria.
  useEffect(() => {
    const legacyId = searchParams.get('doc')
    if (!legacyId) return
    router.replace(`/documentos/${legacyId}`)
  }, [router, searchParams])

  // Restaura posição de rolagem ao voltar da rota /documentos/[id].
  useEffect(() => {
    if (loading) return
    const y = readDocsListScroll()
    if (y == null) return
    clearDocsListScroll()
    requestAnimationFrame(() => {
      window.scrollTo(0, y)
    })
  }, [loading])

  const prefetchDocumento = useCallback(
    (id: string) => {
      if (!id || prefetchedIds.current.has(id)) return
      prefetchedIds.current.add(id)
      router.prefetch(`/documentos/${id}`)
      // Metadados leves (sem content) — aquece cache HTTP do PostgREST.
      void (async () => {
        try {
          await supabase
            .from('documents')
            .select('id, title, agent_type, client_id, client_name, status, created_at')
            .eq('id', id)
            .maybeSingle()
        } catch {
          /* prefetch best-effort */
        }
      })()
    },
    [router],
  )

  const abrirDocumentoNaRota = useCallback(
    (doc: Doc) => {
      saveDocsListScroll(window.scrollY || window.pageYOffset || 0)
      const ret = `${pathname}${buildDocsListSearch({
        q: debouncedSearch,
        arquivados: mostrarArquivados,
      })}`
      saveDocsListReturnPath(ret)
      router.push(`/documentos/${doc.id}`)
    },
    [debouncedSearch, mostrarArquivados, pathname, router],
  )

  async function abrirExtracao(docId: string, meta: {
    title?: string | null
    clientId?: string | null
    clientName?: string | null
  }) {
    const { data, error } = await supabase
      .from('documents')
      .select('extracao_json, title, client_id, client_name')
      .eq('id', docId)
      .maybeSingle()
    if (error || !data) {
      showToast('Não foi possível carregar a extração.')
      return
    }
    const extr = normalizarExtracao(data.extracao_json)
    if (!extr) {
      showToast('Extração ainda não disponível.')
      return
    }
    setExtracaoSelecionada({
      documentId: docId,
      extracao: extr,
      title: data.title || meta.title,
      clientId: data.client_id || meta.clientId,
      clientName: data.client_name || meta.clientName,
    })
  }

  async function excluirDoc(id: string, e: React.MouseEvent) {
    e.stopPropagation()
    if (!confirm('Tem certeza que deseja excluir este documento?')) return
    await supabase.from('documents').delete().eq('id', id)
    setDocs(prev => prev.filter(d => d.id !== id))
    setDocsExtracaoMeta((prev) => prev.filter((d) => d.id !== id))
    if (linkingDoc?.id === id) setLinkingDoc(null)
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
                created_at: new Date().toISOString(),
              },
              ...prev,
            ])
            setDocsExtracaoMeta((prev) => [
              {
                id: documentId,
                title,
                created_at: new Date().toISOString(),
                tem_extracao: true,
              },
              ...prev.filter((d) => d.id !== documentId),
            ])
            setExtracaoSelecionada({ documentId, extracao, title })
          }}
        />
      </div>

      {docsExtracaoMeta.length > 0 && (
        <div className="mb-8">
          <h2 className="text-sm font-bold mb-3 flex items-center gap-2" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
            <FileSearch size={16} color="#D4AF37" /> PDFs com extração ({docsExtracaoMeta.length})
          </h2>
          <div className="space-y-2 mb-4">
            {docsExtracaoMeta.map((d, i) => {
              return (
                <FadeUp key={`ex-${d.id}`} index={i}>
                  <GlassCard intensity={0.35} style={{ padding: 14 }}>
                    <div className="flex items-center gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium truncate" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
                          {formatarTituloDocumento(d.title) || 'PDF jurídico'}
                        </div>
                        <div className="text-xs mt-0.5" style={{ color: isLight ? '#5E5E5E' : '#888' }}>
                          {d.client_name ? `${formatarNome(d.client_name)} · ` : ''}
                          {new Date(d.created_at).toLocaleDateString('pt-BR')}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void abrirExtracao(d.id, {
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
            const doc = d as Doc
            const arquivado = Boolean(doc.client_id && archivedClientIds.has(doc.client_id))
            return (
              <DocListRow
                doc={doc}
                isLight={isLight}
                arquivado={arquivado}
                onResumo={setResumoDoc}
                onAbrirPagina={abrirDocumentoNaRota}
                onPrefetch={prefetchDocumento}
                onVincular={abrirVinculo}
                onExcluir={excluirDoc}
              />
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

      <DocumentoResumoModal
        doc={resumoDoc}
        isLight={isLight}
        onClose={() => setResumoDoc(null)}
        onAbrir={(d) => {
          setResumoDoc(null)
          abrirDocumentoNaRota(d as Doc)
        }}
        onVincular={(d) => {
          setResumoDoc(null)
          setLinkingDoc(d as Doc)
          setLinkClientId(d.client_id || '')
          setLinkManualName(d.client_name || '')
        }}
      />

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
