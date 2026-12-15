'use client'

/**
 * Tela de resultado fullscreen após gerar Seguro-Defeso.
 * Abas: Petição | Folha de rosto | Relatório | Editar.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import { saveAs } from 'file-saver'
import {
  ArrowLeft,
  ChevronDown,
  Download,
  FileText,
  Loader2,
  MoreHorizontal,
  Save,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { createBrowserClient } from '@supabase/ssr'
import dynamic from 'next/dynamic'
import { PeticaoPreview } from '@/components/peticao/PeticaoPreview'
import { SeguroDefesoAbaEditar } from '@/components/agentes/SeguroDefesoAbaEditar'
import { gerarPdfBlob } from '@/components/DownloadButtons'
import { fetchFolhaRostoDocx } from '@/lib/seguro-defeso/fetch-folha-rosto'
import {
  chaveEditorSd,
  documentoEditadoManualmente,
  gravarHtmlEditorNoForm,
  htmlEditadoDoForm,
} from '@/lib/seguro-defeso/edicao-manual'
import { htmlParaDocxBlob } from '@/lib/editor/docx-io'
import { montarHtmlPeticao } from '@/lib/montar-html-peticao'

const DocxPreviewViewer = dynamic(
  () =>
    import('@/components/documentos/DocxPreviewViewer').then((m) => ({
      default: m.DocxPreviewViewer,
    })),
  { ssr: false },
)

const SdDocumentoRichEditor = dynamic(
  () =>
    import('@/components/agentes/SdDocumentoRichEditor').then((m) => ({
      default: m.SdDocumentoRichEditor,
    })),
  { ssr: false },
)
import {
  StatusAnimado,
  ETAPAS_GERAR_PETICAO,
  ETAPAS_AVALIACAO_PECA,
} from '@/components/ui/StatusAnimado'
import {
  A4_HEIGHT_PX,
  A4_WIDTH_PX,
  type DadosAdvogadoPeticao,
  type EstiloPeticao,
} from '@/lib/peticao-export'
import { AGENT_SEGURO_DEFESO } from '@/lib/seguro-defeso/constantes'
import {
  CLASSIFICACAO_APTA,
  type RelatorioConferenciaSeguroDefeso,
} from '@/lib/seguro-defeso/conferencia'
import {
  nomeArquivoFolhaRosto,
  nomeArquivoPeticaoInicial,
  tituloDocumentoSeguroDefeso,
} from '@/lib/seguro-defeso/nomes'
import { pendenciasQuestionarioDoForm } from '@/lib/seguro-defeso/questionario-gaps'
import { showToast, showToastComLink } from '@/lib/ui/toast'
import { asDbPatch } from '@/lib/supabase/as-db-patch'
import type { Database } from '@/lib/supabase/database.types'
import { CampoPosicaoFolhaRosto } from '@/components/peticao/CampoPosicaoFolhaRosto'
import { montarEntregaFolhaRosto } from '@/lib/folha-rosto/entregar'
import {
  documentoTemFolhaSalva,
  MSG_SEM_FOLHA,
  patchMigracaoFolhaLegada,
} from '@/lib/folha-rosto/documentos-antigos'
import {
  CHAVE_FORM_AJUSTES_LINGUAGEM,
  CHAVE_FORM_POSICAO_FOLHA,
  normalizarPosicaoFolha,
  nomesArquivosFolha,
  type PosicaoFolhaRosto,
} from '@/lib/folha-rosto/posicao'

type AbaResultado = 'peticao' | 'folha' | 'relatorio' | 'editar'

type FolhaPreview = {
  htmlPreview: string
  pendencias: string[]
  divergencias: string[]
  fileName?: string
}

type SaveStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'error'

type DownloadKind = 'peticao' | 'folha' | 'tudo' | 'pdf'

type BaselineSalvo = {
  text: string
  title: string
  formJson: string
}

type Props = {
  text: string
  onChange: (text: string) => void
  formData: Record<string, string>
  onFormDataChange?: (data: Record<string, string>) => void
  estilo: EstiloPeticao
  adv: DadosAdvogadoPeticao | null
  isLight?: boolean
  clientId?: string | null
  clientName?: string | null
  fileName: string
  onFileNameChange: (name: string) => void
  documentId?: string | null
  onDocumentIdChange?: (id: string) => void
  /** Timestamp da última gravação no banco (abre como Salvo). */
  updatedAt?: string | null
  onVoltarFormulario: () => void
  onFechar: () => void
  onGerarDeNovo: () => void
  gerandoDeNovo?: boolean
  /** Rótulo do botão Voltar (padrão: formulário). */
  voltarLabel?: string
}

function snapshotBaseline(
  content: string,
  title: string,
  form: Record<string, string>,
): BaselineSalvo {
  return {
    text: content,
    title,
    formJson: JSON.stringify(form),
  }
}

function conteudoDiferenteDoBaseline(
  baseline: BaselineSalvo,
  content: string,
  title: string,
  form: Record<string, string>,
): boolean {
  return (
    content !== baseline.text ||
    title !== baseline.title ||
    JSON.stringify(form) !== baseline.formJson
  )
}

function formatarHora(d: Date): string {
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

const supabase = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

export function SeguroDefesoTelaResultado({
  text,
  onChange,
  formData,
  onFormDataChange,
  estilo,
  adv,
  isLight = false,
  clientId = null,
  clientName = null,
  fileName,
  onFileNameChange,
  documentId = null,
  onDocumentIdChange,
  updatedAt = null,
  onVoltarFormulario,
  onFechar,
  onGerarDeNovo,
  gerandoDeNovo = false,
  voltarLabel = 'Voltar ao formulário',
}: Props) {
  const [aba, setAba] = useState<AbaResultado>('peticao')
  const [titleDraft, setTitleDraft] = useState(fileName)
  const [editingTitle, setEditingTitle] = useState(false)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
  const [salvoEm, setSalvoEm] = useState<Date | null>(() =>
    updatedAt ? new Date(updatedAt) : documentId ? new Date() : null,
  )
  const [docId, setDocId] = useState<string | null>(documentId)
  const [zoom, setZoom] = useState(0.85)
  const [fitZoom, setFitZoom] = useState(0.85)
  const [pagina, setPagina] = useState(1)
  const [totalPaginas, setTotalPaginas] = useState(0)
  const [folha, setFolha] = useState<FolhaPreview | null>(null)
  const [folhaErro, setFolhaErro] = useState<string | null>(null)
  const [carregandoFolha, setCarregandoFolha] = useState(false)
  const [relatorio, setRelatorio] =
    useState<RelatorioConferenciaSeguroDefeso | null>(null)
  const [relErro, setRelErro] = useState<string | null>(null)
  const [carregandoRel, setCarregandoRel] = useState(false)
  const [baixando, setBaixando] = useState<DownloadKind | null>(null)
  const [menuDownloadAberto, setMenuDownloadAberto] = useState(false)
  const [sheetDownloadAberto, setSheetDownloadAberto] = useState(false)
  const [menuMaisAberto, setMenuMaisAberto] = useState(false)
  const [previewCenter, setPreviewCenter] = useState(true)
  const [modoPeticao, setModoPeticao] = useState<'preview' | 'editar'>('preview')
  const [modoFolha, setModoFolha] = useState<'preview' | 'editar'>('preview')
  const [folhaDocxBlob, setFolhaDocxBlob] = useState<Blob | null>(null)
  const [peticaoDocxBlob, setPeticaoDocxBlob] = useState<Blob | null>(null)
  const [mostrarEstruturaFolha, setMostrarEstruturaFolha] = useState(false)
  const previewHostRef = useRef<HTMLDivElement>(null)
  const downloadMenuRef = useRef<HTMLDivElement>(null)
  const menuMaisRef = useRef<HTMLDivElement>(null)
  const tabBtnRefs = useRef<Partial<Record<AbaResultado, HTMLButtonElement | null>>>(
    {},
  )
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const dirtyRef = useRef(false)
  const zoomManualRef = useRef(false)
  const baselineRef = useRef<BaselineSalvo>(
    snapshotBaseline(text, fileName, formData),
  )
  const baselineDocKeyRef = useRef<string | null>(null)

  const nomeCliente =
    (clientName || formData.nome || '').trim() || 'Cliente'
  const posicaoFolha = useMemo(
    () =>
      normalizarPosicaoFolha(
        formData[CHAVE_FORM_POSICAO_FOLHA] || formData.posicao_folha_rosto,
      ),
    [formData],
  )

  const ajustesLinguagem = useMemo(() => {
    const fromRel = relatorio?.ajustes_linguagem || []
    let fromForm: Array<{ antes: string; depois: string }> = []
    const raw = String(formData[CHAVE_FORM_AJUSTES_LINGUAGEM] || '').trim()
    if (raw) {
      try {
        const parsed: unknown = JSON.parse(raw)
        if (Array.isArray(parsed)) {
          fromForm = parsed
            .filter(
              (x): x is { antes: string; depois: string } =>
                !!x &&
                typeof x === 'object' &&
                typeof (x as { antes?: unknown }).antes === 'string' &&
                typeof (x as { depois?: unknown }).depois === 'string',
            )
            .map((x) => ({
              antes: x.antes.trim().slice(0, 120),
              depois: x.depois.trim().slice(0, 120),
            }))
            .filter((x) => x.antes && x.depois)
        }
      } catch {
        fromForm = []
      }
    }
    const seen = new Set<string>()
    const out: Array<{ antes: string; depois: string }> = []
    for (const a of [...fromRel, ...fromForm]) {
      const key = `${a.antes}→${a.depois}`
      if (seen.has(key)) continue
      seen.add(key)
      out.push(a)
    }
    return out
  }, [formData, relatorio])
  const nomesEntrega = useMemo(
    () => nomesArquivosFolha(nomeCliente),
    [nomeCliente],
  )
  const modoCapa = posicaoFolha === 'capa'
  const bg = isLight ? '#F3F4F6' : '#0a0a0a'
  const barBg = isLight ? '#FFFFFF' : '#111111'
  const border = isLight ? '#E5E7EB' : 'rgba(255,255,255,0.1)'
  const ink = isLight ? '#111827' : '#F5F5F5'
  const muted = isLight ? '#6B7280' : '#9CA3AF'
  const downloadPadrao: DownloadKind = aba === 'folha' && !modoCapa
    ? 'folha'
    : modoCapa
      ? 'tudo'
      : 'peticao'
  const labelDownloadPadrao = modoCapa
    ? 'Baixar petição com folha (.docx)'
    : downloadPadrao === 'folha'
      ? 'Baixar folha de rosto (.docx)'
      : 'Baixar petição (.docx)'

  useEffect(() => {
    setTitleDraft(fileName)
  }, [fileName])

  useEffect(() => {
    setDocId(documentId)
  }, [documentId])

  // Baseline = última versão gravada ao abrir o documento (ou após Salvar).
  useEffect(() => {
    const key = `${documentId || 'novo'}::${updatedAt || ''}`
    if (baselineDocKeyRef.current === key) return
    baselineDocKeyRef.current = key
    baselineRef.current = snapshotBaseline(text, fileName, formData)
    setTitleDraft(fileName)
    if (documentId) {
      setSalvoEm(updatedAt ? new Date(updatedAt) : new Date())
      setSaveStatus('idle')
    } else {
      setSalvoEm(null)
      setSaveStatus('idle')
    }
  }, [documentId, updatedAt, text, fileName, formData])

  useEffect(() => {
    dirtyRef.current = saveStatus === 'dirty'
  }, [saveStatus])

  // H2: SD legado com folha → gravar posição 'separada' na 1ª abertura
  useEffect(() => {
    if (!onFormDataChange) return
    const tem = documentoTemFolhaSalva(formData)
    const patch = patchMigracaoFolhaLegada({
      agentKey: 'seguro-defeso-pescador-ribeirinho',
      formData,
      temFolha: tem,
    })
    if (!patch) return
    onFormDataChange({ ...formData, ...patch })
    // só na montagem / quando ainda não há posição
    // eslint-disable-next-line react-hooks/exhaustive-deps -- migração one-shot
  }, [])

  useEffect(() => {
    if (!menuDownloadAberto && !menuMaisAberto) return
    function onDocClick(e: MouseEvent) {
      const t = e.target
      if (!(t instanceof Node)) return
      if (
        menuDownloadAberto &&
        downloadMenuRef.current &&
        !downloadMenuRef.current.contains(t)
      ) {
        setMenuDownloadAberto(false)
      }
      if (
        menuMaisAberto &&
        menuMaisRef.current &&
        !menuMaisRef.current.contains(t)
      ) {
        setMenuMaisAberto(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [menuDownloadAberto, menuMaisAberto])

  useEffect(() => {
    const btn = tabBtnRefs.current[aba]
    if (!btn) return
    btn.scrollIntoView({
      behavior: 'smooth',
      inline: 'nearest',
      block: 'nearest',
    })
  }, [aba])

  useEffect(() => {
    function onBeforeUnload(e: BeforeUnloadEvent) {
      if (!dirtyRef.current) return
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [])

  const atualizarFolha = useCallback(async () => {
    setCarregandoFolha(true)
    setFolhaErro(null)
    try {
      const res = await fetch('/api/seguro-defeso/folha-rosto', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          formData,
          previewOnly: true,
          documentId: docId || undefined,
        }),
      })
      const ct = res.headers.get('content-type') || ''
      if (!ct.includes('application/json')) {
        setFolha(null)
        setFolhaErro(
          `Não consegui montar a folha de rosto agora (HTTP ${res.status}).`,
        )
        return
      }
      const data = (await res.json()) as FolhaPreview & {
        error?: string
        erro?: string
      }
      if (!res.ok) {
        setFolha(null)
        setFolhaErro(
          data.erro ||
            data.error ||
            `Não consegui montar a folha de rosto agora (HTTP ${res.status}).`,
        )
        return
      }
      const htmlEditado = htmlEditadoDoForm(formData, 'folha')
      const html = htmlEditado || String(data.htmlPreview || '').trim()
      if (!html) {
        setFolha(null)
        setFolhaErro('Prévia da folha de rosto veio vazia')
        return
      }
      setFolha({
        htmlPreview: html,
        pendencias: data.pendencias || [],
        divergencias: data.divergencias || [],
        fileName: data.fileName,
      })
      // Prévia = arquivo: busca .docx (não bloqueia UI se falhar).
      void fetchFolhaRostoDocx({ formData, documentId: docId })
        .then(({ blob }) => setFolhaDocxBlob(blob))
        .catch(() => {
          /* fallback HTML no DocxPreviewViewer */
        })
    } catch {
      setFolha(null)
      setFolhaErro('Não consegui montar a folha de rosto agora. Tente de novo.')
    } finally {
      setCarregandoFolha(false)
    }
  }, [formData, docId])

  const atualizarRelatorio = useCallback(async () => {
    setCarregandoRel(true)
    setRelErro(null)
    try {
      const res = await fetch('/api/seguro-defeso/relatorio-conferencia', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ formData }),
      })
      const data = (await res.json()) as {
        relatorio?: RelatorioConferenciaSeguroDefeso
        error?: string
        avisos?: string[]
        semIa?: boolean
      }
      if (!res.ok || !data.relatorio) {
        setRelatorio(null)
        setRelErro(data.error || 'Falha ao gerar relatório de conferência')
        return
      }
      const avisosExtra = [
        ...(data.relatorio.avisos || []),
        ...(data.avisos || []),
      ]
      setRelatorio({
        ...data.relatorio,
        avisos: [...new Set(avisosExtra)],
        sem_ia: data.semIa || data.relatorio.sem_ia,
      })
    } catch {
      setRelErro('Falha de rede ao gerar o relatório')
    } finally {
      setCarregandoRel(false)
    }
  }, [formData])

  useEffect(() => {
    if (Object.keys(formData).length === 0) {
      setFolha(null)
      setFolhaErro(
        'Não há dados do caso salvos neste documento para montar a folha de rosto.',
      )
      setCarregandoFolha(false)
      setRelatorio(null)
      setRelErro(null)
      setCarregandoRel(false)
      return
    }
    void atualizarFolha()
    void atualizarRelatorio()
  }, [atualizarFolha, atualizarRelatorio, formData])

  // Fit-to-width pelo container real (padding lateral 8px).
  useEffect(() => {
    if (aba !== 'peticao') return
    let ro: ResizeObserver | null = null
    let cancelled = false
    const attach = () => {
      const host = previewHostRef.current
      if (!host) {
        if (!cancelled) requestAnimationFrame(attach)
        return
      }
      const update = () => {
        const available = Math.max(0, host.clientWidth - 16)
        if (available <= 0) return
        // Mobile/estreito: cabe na largura. Desktop largo: mantém 0.85 (comportamento anterior).
        const nextFit =
          available < A4_WIDTH_PX
            ? Math.min(1, Math.max(0.35, available / A4_WIDTH_PX))
            : 0.85
        setFitZoom(nextFit)
        if (!zoomManualRef.current) setZoom(nextFit)
      }
      update()
      ro = new ResizeObserver(update)
      ro.observe(host)
    }
    attach()
    return () => {
      cancelled = true
      ro?.disconnect()
    }
  }, [aba])

  useEffect(() => {
    const host = previewHostRef.current
    if (!host || aba !== 'peticao') return
    const available = Math.max(0, host.clientWidth - 16)
    setPreviewCenter(A4_WIDTH_PX * zoom <= available + 0.5)
  }, [aba, zoom])

  // Conta páginas A4 reais (nós de página ou altura / A4). Esconde se não medir.
  useEffect(() => {
    if (aba !== 'peticao') {
      setTotalPaginas(0)
      setPagina(1)
      return
    }
    const t = window.setTimeout(() => {
      const host = previewHostRef.current
      if (!host) {
        setTotalPaginas(0)
        return
      }
      const pages = host.querySelectorAll(
        '.pdf-page, .sm-page, [data-pdf-page]',
      )
      let n = 0
      if (pages.length > 1) {
        n = pages.length
      } else {
        const el =
          (pages[0] as HTMLElement | undefined) ||
          (host.querySelector('.folha-pagina') as HTMLElement | null)
        const h = el?.scrollHeight || el?.offsetHeight || 0
        if (h > 0) n = Math.max(1, Math.ceil(h / A4_HEIGHT_PX))
      }
      setTotalPaginas(n)
      setPagina((p) => (n > 0 ? Math.min(p, n) : 1))
    }, 400)
    return () => window.clearTimeout(t)
  }, [aba, text, zoom])

  useEffect(() => {
    const host = previewHostRef.current
    if (!host || aba !== 'peticao' || totalPaginas < 1) return
    const onScroll = () => {
      const pageH = A4_HEIGHT_PX * zoom
      if (pageH <= 0) return
      const next = Math.min(
        totalPaginas,
        Math.max(1, Math.floor(host.scrollTop / pageH) + 1),
      )
      setPagina(next)
    }
    host.addEventListener('scroll', onScroll, { passive: true })
    onScroll()
    return () => host.removeEventListener('scroll', onScroll)
  }, [aba, zoom, totalPaginas])

  async function persist(
    title: string,
    content: string,
    formOverride?: Record<string, string>,
  ) {
    setSaveStatus('saving')
    const titulo =
      title.trim() || tituloDocumentoSeguroDefeso(nomeCliente)
    const formToSave = formOverride || formData

    let idPersistido = docId
    try {
      if (docId) {
        const posDoc = normalizarPosicaoFolha(
          formToSave[CHAVE_FORM_POSICAO_FOLHA] ||
            formToSave.posicao_folha_rosto,
        )
        const { error } = await supabase
          .from('documents')
          .update(
            asDbPatch<'documents'>({
              title: titulo,
              content,
              form_data: formToSave,
              folha_rosto_posicao: posDoc,
            }),
          )
          .eq('id', docId)
        if (error) throw error
      } else {
        const {
          data: { session },
        } = await supabase.auth.getSession()
        const token = session?.access_token
        const res = await fetch('/api/documento-acesso', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            content,
            title: titulo,
            agent_type: AGENT_SEGURO_DEFESO,
            client_id: clientId,
            client_name: nomeCliente,
          }),
        })
        const data = (await res.json().catch(() => ({}))) as {
          document_id?: string
          error?: string
          detalhe?: string
        }
        if (!res.ok || !data.document_id) {
          throw new Error(data.detalhe || data.error || 'Falha ao salvar')
        }
        idPersistido = data.document_id
        setDocId(data.document_id)
        onDocumentIdChange?.(data.document_id)
      }
      const agora = new Date()
      baselineRef.current = snapshotBaseline(content, titulo, formToSave)
      baselineDocKeyRef.current = `${idPersistido || 'novo'}::${agora.toISOString()}`
      setSalvoEm(agora)
      setSaveStatus('saved')
      onFileNameChange(titulo)
      showToastComLink({
        msg: 'Salvo em Meus documentos',
        linkLabel: 'Abrir',
        href: idPersistido ? `/documentos/${idPersistido}` : '/documentos',
        tipo: 'ok',
      })
      window.setTimeout(
        () => setSaveStatus((s) => (s === 'saved' ? 'idle' : s)),
        4000,
      )
    } catch (err) {
      setSaveStatus('error')
      showToast(
        err instanceof Error ? err.message : 'Erro ao salvar',
        'erro',
      )
    }
  }

  function scheduleSave(nextTitle: string, nextContent: string) {
    const dirty = conteudoDiferenteDoBaseline(
      baselineRef.current,
      nextContent,
      nextTitle,
      formData,
    )
    setSaveStatus(dirty ? 'dirty' : 'idle')
    if (!dirty) return
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      void persist(nextTitle, nextContent)
    }, 3000)
  }

  function handleTextChange(next: string) {
    onChange(next)
    scheduleSave(titleDraft, next)
  }

  async function salvarAgora() {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    await persist(titleDraft, text)
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        void salvarAgora()
      }
      if (e.key === 'Escape' && !editingTitle) {
        if (sheetDownloadAberto) {
          e.preventDefault()
          setSheetDownloadAberto(false)
          return
        }
        if (menuMaisAberto) {
          e.preventDefault()
          setMenuMaisAberto(false)
          return
        }
        e.preventDefault()
        onFechar()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handlers usam state atual
  }, [
    titleDraft,
    text,
    docId,
    editingTitle,
    sheetDownloadAberto,
    menuMaisAberto,
  ])

  async function gerarBlobPeticao(): Promise<{ blob: Blob; name: string }> {
    const name = nomeArquivoPeticaoInicial(nomeCliente)
    const htmlEditado = htmlEditadoDoForm(formData, 'peticao')
    if (htmlEditado && documentoEditadoManualmente(formData)) {
      const blob = await htmlParaDocxBlob(htmlEditado, name.replace(/\.docx$/i, ''))
      setPeticaoDocxBlob(blob)
      return { blob, name }
    }
    const res = await fetch('/api/gerar-documento-docx', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        advogado: adv,
        estilo,
        agentType: AGENT_SEGURO_DEFESO,
        fileName: name.replace(/\.docx$/i, ''),
      }),
    })
    if (!res.ok) throw new Error('Falha ao gerar Petição (.docx)')
    const blob = await res.blob()
    const headerName =
      res.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] ||
      name
    setPeticaoDocxBlob(blob)
    return {
      blob,
      name: headerName.endsWith('.docx') ? headerName : `${headerName}.docx`,
    }
  }

  async function gerarBlobFolha(): Promise<{ blob: Blob; name: string }> {
    const htmlEditado = htmlEditadoDoForm(formData, 'folha')
    if (htmlEditado && documentoEditadoManualmente(formData)) {
      const name = nomeArquivoFolhaRosto(nomeCliente)
      const blob = await htmlParaDocxBlob(
        htmlEditado,
        name.replace(/\.docx$/i, ''),
      )
      // Persiste base64 leve para próximos downloads (sem recalcular).
      try {
        const buf = await blob.arrayBuffer()
        const b64 = btoa(
          Array.from(new Uint8Array(buf), (c) => String.fromCharCode(c)).join(
            '',
          ),
        )
        const next = {
          ...formData,
          [chaveEditorSd('docx_folha_b64')]: b64,
        }
        onFormDataChange?.(next)
        if (docId) {
          void supabase
            .from('documents')
            .update(asDbPatch<'documents'>({ form_data: next }))
            .eq('id', docId)
        }
      } catch {
        /* ignore persist failure */
      }
      setFolhaDocxBlob(blob)
      return { blob, name }
    }
    const { blob, fileName } = await fetchFolhaRostoDocx({
      formData,
      documentId: docId,
    })
    setFolhaDocxBlob(blob)
    return { blob, name: fileName }
  }

  const montarEntregaDownload = useCallback(async () => {
    const [pet, folhaDoc] = await Promise.all([
      gerarBlobPeticao(),
      gerarBlobFolha(),
    ])
    const petBuf = Buffer.from(await pet.blob.arrayBuffer())
    const folhaBuf = Buffer.from(await folhaDoc.blob.arrayBuffer())
    return montarEntregaFolhaRosto({
      posicao: posicaoFolha,
      folhaBuf,
      peticaoBuf: petBuf,
      nomeBase: nomeCliente,
    })
  }, [posicaoFolha, nomeCliente])

  const atualizarPreviewPeticaoDocx = useCallback(async () => {
    if (modoPeticao === 'editar' || !(text || '').trim()) return
    try {
      if (modoCapa) {
        const entrega = await montarEntregaDownload()
        const arquivo = entrega.arquivos[0]
        if (!arquivo) return
        setPeticaoDocxBlob(
          new Blob([new Uint8Array(arquivo.buffer)], {
            type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          }),
        )
        return
      }
      const { blob } = await gerarBlobPeticao()
      setPeticaoDocxBlob(blob)
    } catch {
      setPeticaoDocxBlob(null)
    }
  }, [modoCapa, modoPeticao, montarEntregaDownload, text])

  const trocarPosicaoFolha = useCallback(
    async (nova: PosicaoFolhaRosto) => {
      const normalizada = normalizarPosicaoFolha(nova)
      if (normalizada === posicaoFolha) return
      const next = {
        ...formData,
        [CHAVE_FORM_POSICAO_FOLHA]: normalizada,
      }
      onFormDataChange?.(next)
      setPeticaoDocxBlob(null)
      setFolhaDocxBlob(null)
      if (docId) {
        void supabase
          .from('documents')
          .update(
            asDbPatch<'documents'>({
              form_data: next,
              folha_rosto_posicao: normalizada,
            }),
          )
          .eq('id', docId)
      } else {
        void persist(titleDraft, text, next)
      }
      window.setTimeout(() => void atualizarPreviewPeticaoDocx(), 0)
    },
    [
      posicaoFolha,
      formData,
      onFormDataChange,
      docId,
      titleDraft,
      text,
      atualizarPreviewPeticaoDocx,
    ],
  )

  useEffect(() => {
    void atualizarPreviewPeticaoDocx()
  }, [posicaoFolha, atualizarPreviewPeticaoDocx])

  function fecharMenusDownload() {
    setMenuDownloadAberto(false)
    setSheetDownloadAberto(false)
  }

  function ajustarZoomLargura() {
    zoomManualRef.current = false
    setZoom(fitZoom)
  }

  function alterarZoom(delta: number) {
    zoomManualRef.current = true
    setZoom((z) =>
      Math.min(1.4, Math.max(0.4, Math.round((z + delta) * 100) / 100)),
    )
  }

  async function baixarPeticao() {
    setBaixando('peticao')
    fecharMenusDownload()
    try {
      if (modoCapa) {
        const entrega = await montarEntregaDownload()
        const arquivo = entrega.arquivos[0]
        if (!arquivo) throw new Error('Falha ao montar arquivo')
        saveAs(
          new Blob([new Uint8Array(arquivo.buffer)], {
            type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          }),
          arquivo.nome,
        )
        return
      }
      const { blob } = await gerarBlobPeticao()
      saveAs(blob, nomesEntrega.peticao)
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Falha no download',
        'erro',
      )
    } finally {
      setBaixando(null)
    }
  }

  async function baixarFolha() {
    setBaixando('folha')
    fecharMenusDownload()
    try {
      const { blob } = await gerarBlobFolha()
      saveAs(blob, nomesEntrega.folha)
    } catch {
      showToast(
        'Não foi possível gerar a folha de rosto agora. Tentar de novo',
        'erro',
      )
    } finally {
      setBaixando(null)
    }
  }

  function confirmarGerarDeNovo() {
    if (documentoEditadoManualmente(formData)) {
      const ok = window.confirm(
        'Gerar de novo sobrescreve as edições manuais do documento. Continuar?',
      )
      if (!ok) return
    }
    onGerarDeNovo()
  }

  async function salvarHtmlFolha(html: string) {
    const next = gravarHtmlEditorNoForm(formData, 'folha', html)
    onFormDataChange?.(next)
    await persist(titleDraft, text, next)
  }

  async function baixarTudo() {
    setBaixando('tudo')
    fecharMenusDownload()
    try {
      const entrega = await montarEntregaDownload()
      if (modoCapa) {
        const arquivo = entrega.arquivos[0]
        if (!arquivo) throw new Error('Falha ao montar arquivo')
        saveAs(
          new Blob([new Uint8Array(arquivo.buffer)], {
            type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          }),
          arquivo.nome,
        )
        return
      }
      if (!entrega.zip) throw new Error('Falha ao montar .zip')
      saveAs(
        new Blob([new Uint8Array(entrega.zip)], { type: 'application/zip' }),
        nomesEntrega.zip,
      )
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Falha nos downloads',
        'erro',
      )
    } finally {
      setBaixando(null)
    }
  }

  async function baixarPdf() {
    setBaixando('pdf')
    fecharMenusDownload()
    try {
      if (!(text || '').trim()) {
        throw new Error('Petição sem conteúdo para gerar PDF')
      }
      const blob = await gerarPdfBlob(
        text,
        adv || {},
        estilo,
        AGENT_SEGURO_DEFESO,
      )
      const base = nomeArquivoPeticaoInicial(nomeCliente).replace(/\.docx$/i, '')
      saveAs(blob, `${base}.pdf`)
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Falha ao gerar PDF',
        'erro',
      )
    } finally {
      setBaixando(null)
    }
  }

  function baixarPadrao() {
    if (downloadPadrao === 'tudo') {
      void baixarTudo()
      return
    }
    if (downloadPadrao === 'folha') {
      void baixarFolha()
      return
    }
    void baixarPeticao()
  }

  function commitTitle() {
    const next =
      titleDraft.trim() || tituloDocumentoSeguroDefeso(nomeCliente)
    setTitleDraft(next)
    setEditingTitle(false)
    onFileNameChange(next)
    scheduleSave(next, text)
  }

  function onTitleKey(e: ReactKeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault()
      commitTitle()
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      setTitleDraft(fileName)
      setEditingTitle(false)
    }
  }

  const statusLabel =
    saveStatus === 'dirty'
      ? 'Alterações não salvas'
      : saveStatus === 'saving'
        ? 'Salvando…'
        : saveStatus === 'error'
          ? 'Erro ao salvar'
          : salvoEm
            ? `Salvo às ${formatarHora(salvoEm)}`
            : docId
              ? 'Salvo'
              : 'Alterações não salvas'

  const opcionais = pendenciasQuestionarioDoForm(formData)
  const pendObrigatorias = [
    ...(relatorio?.pendencias || []),
    ...(folha?.pendencias || []),
  ].filter((v, i, a) => a.indexOf(v) === i)
  const opcionaisNaoInformados = opcionais.filter(
    (o) => !pendObrigatorias.some((p) => p.includes(o) || o.includes(p)),
  )

  const abas: Array<{
    id: AbaResultado
    label: string
    labelMobile: string
  }> = [
    { id: 'peticao', label: 'Petição', labelMobile: 'Petição' },
    { id: 'folha', label: 'Folha de rosto', labelMobile: 'Folha de rosto' },
    {
      id: 'relatorio',
      label: 'Relatório de conferência',
      labelMobile: 'Conferência',
    },
    { id: 'editar', label: 'Editar', labelMobile: 'Editar' },
  ]

  const downloadItens: Array<{
    id: DownloadKind
    label: string
    run: () => void
  }> = [
    ...(modoCapa
      ? [
          {
            id: 'tudo' as const,
            label: 'Baixar petição com folha (.docx)',
            run: () => void baixarTudo(),
          },
        ]
      : [
          {
            id: 'peticao' as const,
            label: 'Baixar petição (.docx)',
            run: () => void baixarPeticao(),
          },
          {
            id: 'folha' as const,
            label: 'Baixar folha de rosto (.docx)',
            run: () => void baixarFolha(),
          },
          {
            id: 'tudo' as const,
            label: 'Baixar tudo (.zip)',
            run: () => void baixarTudo(),
          },
        ]),
    {
      id: 'pdf',
      label: 'Baixar PDF',
      run: () => void baixarPdf(),
    },
  ]

  const peticaoVazia = !(text || '').trim()
  const tituloDoc = titleDraft || tituloDocumentoSeguroDefeso(nomeCliente)
  const temAlteracoes = saveStatus === 'dirty' || saveStatus === 'error'
  const salvarMobileDesabilitado =
    saveStatus === 'saving' || !temAlteracoes
  const zoomPct = Math.round(zoom * 100)
  const mesaBg = 'var(--folha-mesa, #d1d5db)'

  return (
    <div
      className="flex flex-col w-full h-full min-h-0 flex-1"
      style={{
        background: bg,
        paddingTop: 'env(safe-area-inset-top, 0px)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
      }}
      data-testid="sd-tela-resultado"
    >
      {/* Barra superior */}
      <header
        className="flex-shrink-0 border-b sticky top-0 z-20"
        style={{ background: barBg, borderColor: border }}
      >
        {/* Mobile: 1 linha de ações + status compacto */}
        <div className="md:hidden px-2 pt-1.5 pb-1">
          <div className="flex items-center gap-1 min-h-[44px]">
            <button
              type="button"
              onClick={onVoltarFormulario}
              aria-label={voltarLabel}
              className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-xl flex-shrink-0"
              style={{ color: muted }}
            >
              <ArrowLeft size={20} />
            </button>

            <div className="min-w-0 flex-1 max-w-full">
              {editingTitle ? (
                <input
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onBlur={commitTitle}
                  onKeyDown={onTitleKey}
                  className="w-full text-sm font-bold px-2 py-2 rounded-lg outline-none"
                  style={{
                    background: isLight ? '#F9FAFB' : '#1a1a1a',
                    color: ink,
                    border: `1px solid ${border}`,
                  }}
                  aria-label="Nome do documento"
                  autoFocus
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setEditingTitle(true)}
                  className="text-left text-sm font-bold truncate w-full min-h-[44px] flex items-center"
                  style={{ color: ink }}
                  title="Renomear"
                >
                  {tituloDoc}
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => void salvarAgora()}
              disabled={salvarMobileDesabilitado}
              className="inline-flex items-center justify-center gap-1 min-h-[44px] px-2.5 rounded-xl text-sm font-bold flex-shrink-0 disabled:opacity-100"
              style={
                salvarMobileDesabilitado
                  ? {
                      background: isLight ? '#E5E7EB' : 'rgba(255,255,255,0.08)',
                      color: muted,
                    }
                  : { background: '#D4AF37', color: '#18213A' }
              }
            >
              {saveStatus === 'saving' ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Save size={16} />
              )}
              Salvar
            </button>

            <button
              type="button"
              onClick={() => {
                setMenuMaisAberto(false)
                setSheetDownloadAberto(true)
              }}
              disabled={baixando != null}
              aria-label="Baixar"
              className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-xl flex-shrink-0 disabled:opacity-60"
              style={{ color: ink }}
            >
              {baixando != null ? (
                <Loader2 size={18} className="animate-spin" />
              ) : (
                <Download size={18} />
              )}
            </button>

            <div className="relative flex-shrink-0" ref={menuMaisRef}>
              <button
                type="button"
                onClick={() => setMenuMaisAberto((v) => !v)}
                aria-label="Mais opções"
                aria-expanded={menuMaisAberto}
                className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-xl"
                style={{ color: ink }}
              >
                <MoreHorizontal size={20} />
              </button>
              {menuMaisAberto ? (
                <div
                  role="menu"
                  className="absolute right-0 mt-1 z-30 min-w-[200px] rounded-xl py-1 shadow-lg"
                  style={{
                    background: isLight ? '#fff' : '#1a1a1a',
                    border: `1px solid ${border}`,
                  }}
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuMaisAberto(false)
                      confirmarGerarDeNovo()
                    }}
                    disabled={gerandoDeNovo}
                    className="w-full text-left px-3 py-3 text-sm font-medium disabled:opacity-60"
                    style={{ color: ink }}
                  >
                    {gerandoDeNovo ? 'Gerando…' : 'Gerar de novo'}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
          <p
            className="text-xs leading-none pl-[52px] pr-2 whitespace-nowrap overflow-hidden text-ellipsis"
            style={{ color: muted, fontSize: 12 }}
            aria-live="polite"
          >
            {statusLabel}
          </p>
        </div>

        {/* Desktop: barra completa */}
        <div className="hidden md:flex flex-wrap items-center gap-2 px-3 sm:px-4 py-2.5">
          <div className="min-w-0 flex-1">
            {editingTitle ? (
              <input
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={commitTitle}
                onKeyDown={onTitleKey}
                className="w-full text-sm font-bold px-2 py-1.5 rounded-lg outline-none"
                style={{
                  background: isLight ? '#F9FAFB' : '#1a1a1a',
                  color: ink,
                  border: `1px solid ${border}`,
                }}
                aria-label="Nome do documento"
                autoFocus
              />
            ) : (
              <button
                type="button"
                onClick={() => setEditingTitle(true)}
                className="text-left text-sm font-bold truncate w-full"
                style={{ color: ink }}
                title="Renomear"
              >
                {tituloDoc}
              </button>
            )}
            <p
              className="text-[11px] mt-0.5"
              style={{ color: muted }}
              aria-live="polite"
            >
              {statusLabel}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void salvarAgora()}
            disabled={saveStatus === 'saving'}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold disabled:opacity-60"
            style={{ background: '#D4AF37', color: '#18213A' }}
          >
            {saveStatus === 'saving' ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Save size={16} />
            )}
            {saveStatus === 'saving' ? 'Salvando…' : 'Salvar'}
          </button>

          <div className="relative" ref={downloadMenuRef}>
            <div
              className="inline-flex rounded-xl overflow-hidden"
              style={{
                border: `1px solid ${border}`,
                background: isLight ? '#fff' : 'rgba(255,255,255,0.04)',
              }}
            >
              <button
                type="button"
                onClick={() => baixarPadrao()}
                disabled={baixando != null}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold disabled:opacity-60"
                style={{ color: ink }}
              >
                {baixando != null ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Download size={14} />
                )}
                {baixando != null ? 'Baixando…' : labelDownloadPadrao}
              </button>
              <button
                type="button"
                aria-label="Mais opções de download"
                aria-expanded={menuDownloadAberto}
                disabled={baixando != null}
                onClick={() => setMenuDownloadAberto((v) => !v)}
                className="px-2 py-2 disabled:opacity-60"
                style={{
                  color: ink,
                  borderLeft: `1px solid ${border}`,
                }}
              >
                <ChevronDown size={14} />
              </button>
            </div>
            {menuDownloadAberto ? (
              <div
                role="menu"
                className="absolute right-0 mt-1 z-30 min-w-[240px] rounded-xl py-1 shadow-lg"
                style={{
                  background: isLight ? '#fff' : '#1a1a1a',
                  border: `1px solid ${border}`,
                }}
              >
                {downloadItens.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    onClick={item.run}
                    className="w-full text-left px-3 py-2 text-xs font-medium hover:opacity-90"
                    style={{
                      color: ink,
                      background:
                        item.id === downloadPadrao
                          ? isLight
                            ? 'rgba(212,175,55,0.12)'
                            : 'rgba(212,175,55,0.15)'
                          : 'transparent',
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <button
            type="button"
            onClick={onVoltarFormulario}
            className="inline-flex items-center px-3 py-2 rounded-xl text-xs font-medium"
            style={{ color: muted, border: `1px solid ${border}` }}
          >
            {voltarLabel}
          </button>

          <button
            type="button"
            onClick={onFechar}
            aria-label="Fechar"
            className="p-2 rounded-lg"
            style={{ color: muted }}
          >
            <X size={18} />
          </button>
        </div>
      </header>

      <div
        className="flex-shrink-0 px-3 sm:px-4 py-2 border-b"
        style={{ background: barBg, borderColor: border }}
      >
        <CampoPosicaoFolhaRosto
          value={posicaoFolha}
          onChange={(pos) => void trocarPosicaoFolha(pos)}
          compact
        />
        {!documentoTemFolhaSalva(formData) ? (
          <div
            className="mt-2 flex flex-wrap items-center gap-2 text-xs"
            style={{ color: muted }}
          >
            <span>{MSG_SEM_FOLHA}</span>
            <button
              type="button"
              className="rounded-lg px-3 py-1.5 font-medium"
              style={{
                background: 'var(--form-accent, #D9A21B)',
                color: '#1a1a1a',
              }}
              onClick={() => {
                setAba('folha')
                void gerarBlobFolha()
              }}
            >
              Gerar agora
            </button>
          </div>
        ) : null}
      </div>

      {/* Abas */}
      <nav
        className="flex-shrink-0 relative border-b"
        style={{ background: barBg, borderColor: border }}
        aria-label="Resultado Seguro-Defeso"
      >
        <div
          className="flex gap-0 overflow-x-auto overscroll-x-contain px-2 snap-x snap-mandatory [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
          role="tablist"
        >
          {abas.map((t) => {
            const active = aba === t.id
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                ref={(el) => {
                  tabBtnRefs.current[t.id] = el
                }}
                onClick={() => setAba(t.id)}
                className="px-4 min-h-[44px] text-sm font-semibold whitespace-nowrap transition-colors snap-start flex-shrink-0"
                style={{
                  color: active ? '#D4AF37' : muted,
                  borderBottom: active
                    ? '2px solid #D4AF37'
                    : '2px solid transparent',
                }}
              >
                <span className="md:hidden">{t.labelMobile}</span>
                <span className="hidden md:inline">{t.label}</span>
              </button>
            )
          })}
        </div>
        <div
          className="pointer-events-none absolute inset-y-0 left-0 w-6 md:hidden"
          style={{
            background: `linear-gradient(to right, ${barBg}, transparent)`,
          }}
          aria-hidden
        />
        <div
          className="pointer-events-none absolute inset-y-0 right-0 w-6 md:hidden"
          style={{
            background: `linear-gradient(to left, ${barBg}, transparent)`,
          }}
          aria-hidden
        />
      </nav>

      {/* Conteúdo */}
      <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
        {aba === 'peticao' && (
          <div className="flex-1 min-h-0 flex flex-col">
            <div
              className="flex-shrink-0 flex items-center gap-1 px-2 py-1 border-b min-h-[44px]"
              style={{ borderColor: border, background: barBg }}
            >
              <button
                type="button"
                onClick={() => alterarZoom(-0.1)}
                className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-lg"
                style={{ color: muted }}
                title="Diminuir zoom"
                aria-label="Diminuir zoom"
              >
                <ZoomOut size={18} />
              </button>
              <span
                className="text-sm font-medium tabular-nums min-w-[3.25rem] text-center"
                style={{ color: muted }}
              >
                {zoomPct}%
              </span>
              <button
                type="button"
                onClick={() => alterarZoom(0.1)}
                className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-lg"
                style={{ color: muted }}
                title="Aumentar zoom"
                aria-label="Aumentar zoom"
              >
                <ZoomIn size={18} />
              </button>
              <button
                type="button"
                onClick={ajustarZoomLargura}
                className="text-sm px-3 min-h-[44px] rounded-md font-medium"
                style={{ color: muted, border: `1px solid ${border}` }}
              >
                <span className="md:hidden">Ajustar</span>
                <span className="hidden md:inline">Ajustar à largura</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setModoPeticao((m) =>
                    m === 'preview' ? 'editar' : 'preview',
                  )
                }
                className="text-sm px-3 min-h-[44px] rounded-md font-medium"
                style={{
                  color: modoPeticao === 'editar' ? '#D4AF37' : muted,
                  border: `1px solid ${
                    modoPeticao === 'editar'
                      ? 'rgba(212,175,55,0.45)'
                      : border
                  }`,
                }}
              >
                {modoPeticao === 'editar' ? 'Prévia' : 'Editar'}
              </button>
              {totalPaginas > 0 ? (
                <span
                  className="text-sm ml-auto tabular-nums whitespace-nowrap pr-1"
                  style={{ color: muted }}
                >
                  <span className="md:hidden">
                    Pág. {pagina}/{totalPaginas}
                  </span>
                  <span className="hidden md:inline">
                    Página {pagina} / {totalPaginas}
                  </span>
                </span>
              ) : (
                <span className="ml-auto" />
              )}
              <button
                type="button"
                disabled={totalPaginas < 1 || pagina <= 1}
                onClick={() => {
                  const host = previewHostRef.current
                  const next = Math.max(1, pagina - 1)
                  setPagina(next)
                  if (host) {
                    host.scrollTo({
                      top: (next - 1) * A4_HEIGHT_PX * zoom,
                      behavior: 'smooth',
                    })
                  }
                }}
                className="hidden md:inline text-[11px] px-2 disabled:opacity-40"
                style={{ color: muted }}
              >
                ←
              </button>
              <button
                type="button"
                disabled={totalPaginas < 1 || pagina >= totalPaginas}
                onClick={() => {
                  const host = previewHostRef.current
                  const next = Math.min(totalPaginas, pagina + 1)
                  setPagina(next)
                  if (host) {
                    host.scrollTo({
                      top: (next - 1) * A4_HEIGHT_PX * zoom,
                      behavior: 'smooth',
                    })
                  }
                }}
                className="hidden md:inline text-[11px] px-2 disabled:opacity-40"
                style={{ color: muted }}
              >
                →
              </button>
            </div>
            {modoPeticao === 'editar' && !peticaoVazia ? (
              <SdDocumentoRichEditor
                htmlInicial={
                  htmlEditadoDoForm(formData, 'peticao') ||
                  montarHtmlPeticao({
                    text,
                    adv: adv || {},
                    estilo,
                    agentType: AGENT_SEGURO_DEFESO,
                    comMargens: false,
                  })
                }
                onSave={async (html) => {
                  const next = gravarHtmlEditorNoForm(formData, 'peticao', html)
                  onFormDataChange?.(next)
                  await persist(titleDraft, text, next)
                }}
                isLight={isLight}
                label="Petição"
                className="h-full min-h-0 flex-1"
              />
            ) : (
              <div
                ref={previewHostRef}
                className="flex-1 min-h-0 overflow-auto"
                style={{
                  background: mesaBg,
                  padding: 8,
                  touchAction: 'pan-x pan-y pinch-zoom',
                }}
              >
                {peticaoVazia ? (
                  <div
                    className="w-full max-w-lg rounded-xl p-6 space-y-2 shadow-sm mx-auto"
                    style={{
                      background: isLight ? '#fff' : '#14120E',
                      border: `1px solid ${border}`,
                      color: ink,
                    }}
                  >
                    <p className="text-sm font-semibold">
                      Petição sem conteúdo salvo
                    </p>
                    <p className="text-sm" style={{ color: muted }}>
                      Este documento não tem o texto da petição no banco. Gere de
                      novo pela aba Editar ou volte e abra outro documento.
                    </p>
                  </div>
                ) : peticaoDocxBlob ? (
                  <div
                    style={{
                      width: A4_WIDTH_PX * zoom,
                      marginLeft: previewCenter ? 'auto' : 0,
                      marginRight: previewCenter ? 'auto' : 0,
                    }}
                  >
                    <DocxPreviewViewer
                      docxBlob={peticaoDocxBlob}
                      htmlFallback={null}
                      scale={1}
                    />
                  </div>
                ) : (
                  <div
                    style={{
                      width: A4_WIDTH_PX * zoom,
                      marginLeft: previewCenter ? 'auto' : 0,
                      marginRight: previewCenter ? 'auto' : 0,
                    }}
                  >
                    <PeticaoPreview
                      text={text}
                      estilo={estilo}
                      adv={adv || {}}
                      agentType={AGENT_SEGURO_DEFESO}
                      className="shadow-xl"
                      fixedScale={zoom}
                      hostScroll={false}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {aba === 'folha' && (
          <div className="flex-1 min-h-0 flex flex-col" style={{ background: mesaBg }}>
            <div
              className="flex-shrink-0 flex flex-wrap items-center gap-2 px-3 py-2 border-b"
              style={{ borderColor: border, background: barBg }}
            >
              <button
                type="button"
                onClick={() => setModoFolha('preview')}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold"
                style={{
                  background:
                    modoFolha === 'preview'
                      ? 'rgba(212,175,55,0.2)'
                      : 'transparent',
                  color: modoFolha === 'preview' ? '#D4AF37' : muted,
                }}
              >
                Prévia
              </button>
              <button
                type="button"
                onClick={() => setModoFolha('editar')}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold"
                style={{
                  background:
                    modoFolha === 'editar'
                      ? 'rgba(212,175,55,0.2)'
                      : 'transparent',
                  color: modoFolha === 'editar' ? '#D4AF37' : muted,
                }}
              >
                Editar documento
              </button>
              <button
                type="button"
                onClick={() => void baixarFolha()}
                disabled={baixando != null}
                className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold"
                style={{ background: '#D4AF37', color: '#18213A' }}
              >
                <Download size={14} />
                {baixando === 'folha' ? 'Baixando…' : 'Baixar folha de rosto'}
              </button>
            </div>

            {modoFolha === 'editar' ? (
              <SdDocumentoRichEditor
                htmlInicial={
                  htmlEditadoDoForm(formData, 'folha') ||
                  folha?.htmlPreview ||
                  '<p></p>'
                }
                onSave={salvarHtmlFolha}
                mostrarEstrutura={mostrarEstruturaFolha}
                onMostrarEstruturaChange={setMostrarEstruturaFolha}
                isLight={isLight}
                label="Folha de rosto"
                className="h-full min-h-0 flex-1"
              />
            ) : (
              <div className="flex-1 min-h-0 overflow-auto p-4 sm:p-6">
                <div className="max-w-3xl mx-auto space-y-3">
                  {carregandoFolha ? (
                    <div
                      className="rounded-xl p-8 shadow-sm"
                      style={{ background: '#fff', color: '#111' }}
                    >
                      <StatusAnimado
                        ativo
                        variante="bloco"
                        etapas={ETAPAS_GERAR_PETICAO}
                      />
                    </div>
                  ) : folhaErro || !folha?.htmlPreview ? (
                    <div
                      className="rounded-xl p-6 shadow-sm space-y-3"
                      style={{
                        background: isLight ? '#fff' : '#14120E',
                        border: `1px solid ${border}`,
                      }}
                    >
                      <p className="text-sm" style={{ color: '#EF4444' }}>
                        {folhaErro ||
                          'Não foi possível exibir a prévia da folha de rosto.'}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void atualizarFolha()}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold"
                          style={{ background: '#D4AF37', color: '#18213A' }}
                        >
                          Tentar de novo
                        </button>
                        <button
                          type="button"
                          onClick={() => void baixarFolha()}
                          disabled={baixando != null}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold"
                          style={{ border: `1px solid ${border}`, color: ink }}
                        >
                          <Download size={14} />
                          Baixar folha de rosto
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div
                      className="mx-auto min-h-[297mm] w-full max-w-[210mm]"
                      data-testid="sd-folha-previa"
                    >
                      <DocxPreviewViewer
                        docxBlob={folhaDocxBlob}
                        htmlFallback={folha.htmlPreview}
                        scale={1}
                      />
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {aba === 'relatorio' && (
          <div className="flex-1 min-h-0 overflow-auto p-4 sm:p-6">
            <div className="max-w-3xl mx-auto space-y-4">
              {carregandoRel ? (
                <StatusAnimado
                  ativo
                  variante="bloco"
                  etapas={ETAPAS_AVALIACAO_PECA}
                />
              ) : relErro ? (
                <div className="space-y-2">
                  <p className="text-sm text-red-500">{relErro}</p>
                  <button
                    type="button"
                    onClick={() => void atualizarRelatorio()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold"
                    style={{ background: '#D4AF37', color: '#18213A' }}
                  >
                    Tentar de novo
                  </button>
                </div>
              ) : !relatorio ? (
                <div
                  className="rounded-xl p-6 space-y-3"
                  style={{
                    background: isLight ? '#fff' : '#14120E',
                    border: `1px solid ${border}`,
                  }}
                >
                  <p className="text-sm font-semibold" style={{ color: ink }}>
                    Relatório de conferência não disponível
                  </p>
                  <p className="text-sm" style={{ color: muted }}>
                    {Object.keys(formData).length === 0
                      ? 'Não há dados do caso salvos neste documento para montar a conferência.'
                      : 'O relatório ainda não foi gerado para este documento.'}
                  </p>
                  {Object.keys(formData).length > 0 ? (
                    <button
                      type="button"
                      onClick={() => void atualizarRelatorio()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold"
                      style={{ background: '#D4AF37', color: '#18213A' }}
                    >
                      Rodar conferência
                    </button>
                  ) : null}
                </div>
              ) : (
                <>
                  <div
                    className="rounded-xl px-4 py-3 text-sm font-bold"
                    style={{
                      background:
                        relatorio.classificacao === CLASSIFICACAO_APTA
                          ? 'rgba(16,185,129,0.15)'
                          : 'rgba(245,158,11,0.15)',
                      color:
                        relatorio.classificacao === CLASSIFICACAO_APTA
                          ? '#059669'
                          : '#B45309',
                      border: `1px solid ${
                        relatorio.classificacao === CLASSIFICACAO_APTA
                          ? 'rgba(16,185,129,0.35)'
                          : 'rgba(245,158,11,0.35)'
                      }`,
                    }}
                  >
                    {relatorio.classificacao}
                    {relatorio.sem_ia ? (
                      <span className="font-normal opacity-80">
                        {' '}
                        · determinístico (sem IA)
                      </span>
                    ) : null}
                  </div>

                  {(
                    [
                      ['01 Documental / Cadastral', relatorio.ponto01_conferencia_cadastral],
                      ['02 Documental', relatorio.ponto02_conferencia_documental],
                      ['03 Entrevista', relatorio.ponto03_entrevista_administrativa],
                      ['04 Estratégia', relatorio.ponto04_estrategia_juridica],
                      ['05 Alterações na matriz', relatorio.ponto05_alteracoes_na_matriz],
                      ['06 Conclusão', relatorio.ponto06_conclusao],
                    ] as const
                  ).map(([titulo, corpo]) => (
                    <section
                      key={titulo}
                      className="rounded-xl p-4"
                      style={{
                        background: isLight ? '#fff' : '#14120E',
                        border: `1px solid ${border}`,
                      }}
                    >
                      <h3
                        className="text-xs font-bold tracking-wide mb-2"
                        style={{ color: '#D4AF37' }}
                      >
                        {titulo}
                      </h3>
                      <p
                        className="text-sm leading-relaxed whitespace-pre-wrap"
                        style={{ color: ink }}
                      >
                        {corpo}
                      </p>
                    </section>
                  ))}

                  <section
                    className="rounded-xl p-4 space-y-3"
                    style={{
                      background: isLight ? '#fff' : '#14120E',
                      border: `1px solid ${border}`,
                    }}
                  >
                    <h3 className="text-xs font-bold" style={{ color: '#D4AF37' }}>
                      Pendências obrigatórias
                    </h3>
                    {pendObrigatorias.length === 0 ? (
                      <p className="text-sm" style={{ color: muted }}>
                        Nenhuma pendência obrigatória.
                      </p>
                    ) : (
                      <ul className="list-disc pl-5 text-sm space-y-1" style={{ color: ink }}>
                        {pendObrigatorias.map((p) => (
                          <li key={p}>
                            <button
                              type="button"
                              className="underline text-left"
                              onClick={onVoltarFormulario}
                            >
                              {p}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    <h3
                      className="text-xs font-bold pt-2"
                      style={{ color: muted }}
                    >
                      Opcionais não informados
                    </h3>
                    {opcionaisNaoInformados.length === 0 ? (
                      <p className="text-sm" style={{ color: muted }}>
                        Todos os opcionais do questionário foram informados.
                      </p>
                    ) : (
                      <ul className="list-disc pl-5 text-sm space-y-1" style={{ color: muted }}>
                        {opcionaisNaoInformados.map((p) => (
                          <li key={p}>{p}</li>
                        ))}
                      </ul>
                    )}
                  </section>

                  {ajustesLinguagem.length > 0 ? (
                    <details
                      className="rounded-xl p-4"
                      style={{
                        background: isLight ? '#fff' : '#14120E',
                        border: `1px solid ${border}`,
                      }}
                    >
                      <summary
                        className="text-xs font-bold cursor-pointer select-none"
                        style={{ color: muted }}
                      >
                        Ajustes automáticos de linguagem ({ajustesLinguagem.length})
                      </summary>
                      <ul
                        className="mt-3 list-disc pl-5 text-sm space-y-1.5"
                        style={{ color: ink }}
                      >
                        {ajustesLinguagem.map((a, i) => (
                          <li key={`${a.antes}-${i}`}>
                            “{a.antes}
                            {a.antes.length >= 120 ? '…' : ''}” → “{a.depois}
                            {a.depois.length >= 120 ? '…' : ''}”
                          </li>
                        ))}
                      </ul>
                    </details>
                  ) : null}
                </>
              )}
            </div>
          </div>
        )}

        {aba === 'editar' && (
          <div className="flex-1 min-h-0 overflow-hidden">
            {Object.keys(formData).length === 0 ? (
              <div className="h-full overflow-auto p-4 sm:p-6">
                <div
                  className="max-w-lg mx-auto rounded-xl p-6 space-y-2"
                  style={{
                    background: isLight ? '#fff' : '#14120E',
                    border: `1px solid ${border}`,
                  }}
                >
                  <p className="text-sm font-semibold" style={{ color: ink }}>
                    Dados do caso não salvos
                  </p>
                  <p className="text-sm" style={{ color: muted }}>
                    Este documento não tem o formulário (form_data) persistido.
                    Não é possível editar os campos do Seguro-Defeso aqui. Gere a
                    peça de novo para gravar os dados do caso.
                  </p>
                </div>
              </div>
            ) : (
              <SeguroDefesoAbaEditar
                formData={formData}
                text={text}
                estilo={estilo}
                adv={adv}
                isLight={isLight}
                clientId={clientId}
                officeId={adv?.office_id || null}
                onFormPatch={async (nextForm) => {
                  onFormDataChange?.(nextForm)
                  await persist(titleDraft, text, nextForm)
                }}
                onAplicar={async ({ formData: nextForm, content }) => {
                  onFormDataChange?.(nextForm)
                  onChange(content)
                  await persist(titleDraft, content, nextForm)
                }}
              />
            )}
          </div>
        )}
      </div>

      {/* Rodapé ações — só desktop; no mobile vai para sheet/menu */}
      {aba !== 'editar' && (
        <footer
          className="hidden md:flex flex-shrink-0 flex-wrap items-center gap-2 px-4 py-3 border-t"
          style={{ background: barBg, borderColor: border }}
        >
          <button
            type="button"
            onClick={confirmarGerarDeNovo}
            disabled={gerandoDeNovo}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold"
            style={{ border: `1px solid ${border}`, color: ink }}
          >
            <FileText size={14} />
            {gerandoDeNovo ? 'Gerando…' : 'Gerar de novo'}
          </button>
          <button
            type="button"
            onClick={() => void baixarTudo()}
            disabled={baixando != null}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold"
            style={{ background: '#D4AF37', color: '#18213A' }}
          >
            <Download size={14} />
            {baixando === 'tudo'
              ? 'Baixando…'
              : 'Baixar tudo (.zip com os dois)'}
          </button>
        </footer>
      )}

      {/* Bottom sheet de download (mobile) */}
      {sheetDownloadAberto ? (
        <div className="md:hidden fixed inset-0 z-[60]">
          <button
            type="button"
            aria-label="Fechar"
            className="absolute inset-0"
            style={{ background: 'rgba(0,0,0,0.45)' }}
            onClick={() => setSheetDownloadAberto(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Baixar documento"
            className="absolute inset-x-0 bottom-0 rounded-t-3xl overflow-hidden"
            style={{
              background: isLight ? '#fff' : '#1a1a1a',
              paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))',
              maxHeight: 'min(70dvh, 480px)',
            }}
          >
            <div className="flex items-center justify-between px-5 pt-4 pb-2">
              <div>
                <div
                  className="mx-auto mb-3 h-1 w-10 rounded-full"
                  style={{
                    background: isLight
                      ? 'rgba(0,0,0,0.12)'
                      : 'rgba(255,255,255,0.15)',
                  }}
                />
                <h2 className="text-base font-bold" style={{ color: ink }}>
                  Baixar
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSheetDownloadAberto(false)}
                className="min-w-[44px] min-h-[44px] rounded-full inline-flex items-center justify-center"
                style={{ color: muted }}
                aria-label="Fechar"
              >
                <X size={18} />
              </button>
            </div>
            <div className="px-3 pb-2 space-y-1">
              {downloadItens.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.run}
                  disabled={baixando != null}
                  className="w-full text-left px-4 min-h-[48px] rounded-xl text-sm font-medium disabled:opacity-60"
                  style={{
                    color: ink,
                    background:
                      item.id === downloadPadrao
                        ? isLight
                          ? 'rgba(212,175,55,0.12)'
                          : 'rgba(212,175,55,0.15)'
                        : 'transparent',
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
