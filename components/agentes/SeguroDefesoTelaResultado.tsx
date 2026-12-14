'use client'

/**
 * Tela de resultado fullscreen após gerar Seguro-Defeso.
 * Abas: Petição | Folha de rosto | Relatório | Editar.
 */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import { saveAs } from 'file-saver'
import PizZip from 'pizzip'
import {
  ChevronDown,
  Download,
  FileText,
  Loader2,
  Save,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { createBrowserClient } from '@supabase/ssr'
import { PeticaoPreview } from '@/components/peticao/PeticaoPreview'
import { SeguroDefesoAbaEditar } from '@/components/agentes/SeguroDefesoAbaEditar'
import { gerarPdfBlob } from '@/components/DownloadButtons'
import {
  StatusAnimado,
  ETAPAS_GERAR_PETICAO,
  ETAPAS_AVALIACAO_PECA,
} from '@/components/ui/StatusAnimado'
import type { DadosAdvogadoPeticao, EstiloPeticao } from '@/lib/peticao-export'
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
  const [pagina, setPagina] = useState(1)
  const [totalPaginas, setTotalPaginas] = useState(1)
  const [folha, setFolha] = useState<FolhaPreview | null>(null)
  const [folhaErro, setFolhaErro] = useState<string | null>(null)
  const [carregandoFolha, setCarregandoFolha] = useState(false)
  const [relatorio, setRelatorio] =
    useState<RelatorioConferenciaSeguroDefeso | null>(null)
  const [relErro, setRelErro] = useState<string | null>(null)
  const [carregandoRel, setCarregandoRel] = useState(false)
  const [baixando, setBaixando] = useState<DownloadKind | null>(null)
  const [menuDownloadAberto, setMenuDownloadAberto] = useState(false)
  const previewHostRef = useRef<HTMLDivElement>(null)
  const downloadMenuRef = useRef<HTMLDivElement>(null)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const dirtyRef = useRef(false)
  const baselineRef = useRef<BaselineSalvo>(
    snapshotBaseline(text, fileName, formData),
  )
  const baselineDocKeyRef = useRef<string | null>(null)

  const nomeCliente =
    (clientName || formData.nome || '').trim() || 'Cliente'
  const bg = isLight ? '#F3F4F6' : '#0a0a0a'
  const barBg = isLight ? '#FFFFFF' : '#111111'
  const border = isLight ? '#E5E7EB' : 'rgba(255,255,255,0.1)'
  const ink = isLight ? '#111827' : '#F5F5F5'
  const muted = isLight ? '#6B7280' : '#9CA3AF'
  const downloadPadrao: DownloadKind = aba === 'folha' ? 'folha' : 'peticao'
  const labelDownloadPadrao =
    downloadPadrao === 'folha'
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

  useEffect(() => {
    if (!menuDownloadAberto) return
    function onDocClick(e: MouseEvent) {
      const host = downloadMenuRef.current
      if (!host) return
      if (e.target instanceof Node && !host.contains(e.target)) {
        setMenuDownloadAberto(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [menuDownloadAberto])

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
        body: JSON.stringify({ formData, previewOnly: true }),
      })
      const ct = res.headers.get('content-type') || ''
      if (!ct.includes('application/json')) {
        setFolha(null)
        setFolhaErro(
          `Não consegui montar a folha de rosto agora (HTTP ${res.status}).`,
        )
        return
      }
      const data = (await res.json()) as FolhaPreview & { error?: string }
      if (!res.ok) {
        setFolha(null)
        setFolhaErro(
          data.error ||
            `Não consegui montar a folha de rosto agora (HTTP ${res.status}).`,
        )
        return
      }
      const html = String(data.htmlPreview || '').trim()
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
    } catch {
      setFolha(null)
      setFolhaErro('Não consegui montar a folha de rosto agora. Tente de novo.')
    } finally {
      setCarregandoFolha(false)
    }
  }, [formData])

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

  // Conta páginas A4 na prévia
  useEffect(() => {
    if (aba !== 'peticao') return
    const t = window.setTimeout(() => {
      const host = previewHostRef.current
      if (!host) return
      const pages = host.querySelectorAll('.pdf-page, .sm-page, [data-pdf-page]')
      const n = Math.max(1, pages.length || 1)
      setTotalPaginas(n)
      setPagina((p) => Math.min(p, n))
    }, 400)
    return () => window.clearTimeout(t)
  }, [aba, text, zoom])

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
        const { error } = await supabase
          .from('documents')
          .update(
            asDbPatch<'documents'>({
              title: titulo,
              content,
              form_data: formToSave,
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
        e.preventDefault()
        onFechar()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handlers usam state atual
  }, [titleDraft, text, docId, editingTitle])

  async function gerarBlobPeticao(): Promise<{ blob: Blob; name: string }> {
    const res = await fetch('/api/gerar-documento-docx', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        advogado: adv,
        estilo,
        agentType: AGENT_SEGURO_DEFESO,
        fileName: nomeArquivoPeticaoInicial(nomeCliente).replace(/\.docx$/i, ''),
      }),
    })
    if (!res.ok) throw new Error('Falha ao gerar Petição (.docx)')
    const blob = await res.blob()
    const name =
      res.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] ||
      nomeArquivoPeticaoInicial(nomeCliente)
    return {
      blob,
      name: name.endsWith('.docx') ? name : `${name}.docx`,
    }
  }

  async function gerarBlobFolha(): Promise<{ blob: Blob; name: string }> {
    const res = await fetch('/api/seguro-defeso/folha-rosto', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ formData, previewOnly: false }),
    })
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string }
      throw new Error(err.error || 'Falha ao gerar Folha de Rosto')
    }
    const blob = await res.blob()
    const name =
      res.headers
        .get('Content-Disposition')
        ?.match(/filename="([^"]+)"/)?.[1] ||
      nomeArquivoFolhaRosto(nomeCliente)
    return { blob, name }
  }

  async function baixarPeticao() {
    setBaixando('peticao')
    setMenuDownloadAberto(false)
    try {
      const { blob, name } = await gerarBlobPeticao()
      saveAs(blob, name)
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
    setMenuDownloadAberto(false)
    try {
      const { blob, name } = await gerarBlobFolha()
      saveAs(blob, name)
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Falha no download da folha',
        'erro',
      )
    } finally {
      setBaixando(null)
    }
  }

  async function baixarTudo() {
    setBaixando('tudo')
    setMenuDownloadAberto(false)
    try {
      const [pet, folhaDoc] = await Promise.all([
        gerarBlobPeticao(),
        gerarBlobFolha(),
      ])
      const zip = new PizZip()
      zip.file(pet.name, await pet.blob.arrayBuffer())
      zip.file(folhaDoc.name, await folhaDoc.blob.arrayBuffer())
      const zipBlob = zip.generate({ type: 'blob' })
      const base =
        String(nomeCliente || 'Cliente')
          .normalize('NFD')
          .replace(/\p{M}/gu, '')
          .replace(/[^a-zA-Z0-9]+/g, '_')
          .replace(/^_|_$/g, '')
          .slice(0, 50) || 'Cliente'
      saveAs(zipBlob, `Seguro_Defeso_${base}.zip`)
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
    setMenuDownloadAberto(false)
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

  const abas: Array<{ id: AbaResultado; label: string }> = [
    { id: 'peticao', label: 'Petição' },
    { id: 'folha', label: 'Folha de rosto' },
    { id: 'relatorio', label: 'Relatório de conferência' },
    { id: 'editar', label: 'Editar' },
  ]

  const peticaoVazia = !(text || '').trim()

  return (
    <div
      className="flex flex-col w-full h-full min-h-0 flex-1"
      style={{ background: bg }}
      data-testid="sd-tela-resultado"
    >
      {/* Barra superior */}
      <header
        className="flex-shrink-0 flex flex-wrap items-center gap-2 px-3 sm:px-4 py-2.5 border-b sticky top-0 z-20"
        style={{ background: barBg, borderColor: border }}
      >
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
              {titleDraft || tituloDocumentoSeguroDefeso(nomeCliente)}
            </button>
          )}
          <p className="text-[11px] mt-0.5" style={{ color: muted }} aria-live="polite">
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
              {(
                [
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
                    label: 'Baixar tudo (.zip com os dois)',
                    run: () => void baixarTudo(),
                  },
                  {
                    id: 'pdf' as const,
                    label: 'Baixar PDF',
                    run: () => void baixarPdf(),
                  },
                ] as const
              ).map((item) => (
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
      </header>

      {/* Abas */}
      <nav
        className="flex-shrink-0 flex gap-0 overflow-x-auto border-b px-2"
        style={{ background: barBg, borderColor: border }}
        role="tablist"
        aria-label="Resultado Seguro-Defeso"
      >
        {abas.map((t) => {
          const active = aba === t.id
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setAba(t.id)}
              className="px-4 py-3 text-sm font-semibold whitespace-nowrap transition-colors"
              style={{
                color: active ? '#D4AF37' : muted,
                borderBottom: active
                  ? '2px solid #D4AF37'
                  : '2px solid transparent',
              }}
            >
              {t.label}
            </button>
          )
        })}
      </nav>

      {/* Conteúdo */}
      <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
        {aba === 'peticao' && (
          <div className="flex-1 min-h-0 flex flex-col">
            <div
              className="flex-shrink-0 flex items-center justify-center gap-2 py-2 border-b"
              style={{ borderColor: border, background: barBg }}
            >
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.4, z - 0.1))}
                className="p-1.5 rounded-lg"
                style={{ color: muted }}
                title="Diminuir zoom"
              >
                <ZoomOut size={16} />
              </button>
              <button
                type="button"
                onClick={() => setZoom(0.85)}
                className="text-[11px] px-2 py-1 rounded-md font-medium"
                style={{ color: muted, border: `1px solid ${border}` }}
              >
                Ajustar à largura
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.4, z + 0.1))}
                className="p-1.5 rounded-lg"
                style={{ color: muted }}
                title="Aumentar zoom"
              >
                <ZoomIn size={16} />
              </button>
              <span className="text-[11px] ml-3" style={{ color: muted }}>
                Página {pagina} / {totalPaginas}
              </span>
              <button
                type="button"
                disabled={pagina <= 1}
                onClick={() => setPagina((p) => Math.max(1, p - 1))}
                className="text-[11px] px-2 disabled:opacity-40"
                style={{ color: muted }}
              >
                ←
              </button>
              <button
                type="button"
                disabled={pagina >= totalPaginas}
                onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))}
                className="text-[11px] px-2 disabled:opacity-40"
                style={{ color: muted }}
              >
                →
              </button>
            </div>
            <div
              ref={previewHostRef}
              className="flex-1 min-h-0 overflow-auto flex justify-center p-4"
              style={{ background: isLight ? '#D1D5DB' : '#1a1a16' }}
            >
              {peticaoVazia ? (
                <div
                  className="self-start w-full max-w-lg rounded-xl p-6 space-y-2 shadow-sm"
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
              ) : (
                <div
                  style={{
                    transform: `scale(${zoom})`,
                    transformOrigin: 'top center',
                    width: '210mm',
                  }}
                >
                  <PeticaoPreview
                    text={text}
                    estilo={estilo}
                    adv={adv || {}}
                    agentType={AGENT_SEGURO_DEFESO}
                    className="shadow-xl"
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {aba === 'folha' && (
          <div
            className="flex-1 min-h-0 overflow-auto p-4 sm:p-6"
            style={{ background: isLight ? '#D1D5DB' : '#1a1a16' }}
          >
            <div className="max-w-3xl mx-auto space-y-3">
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => void baixarFolha()}
                  disabled={baixando != null}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold"
                  style={{ background: '#D4AF37', color: '#18213A' }}
                >
                  <Download size={14} />
                  Baixar folha de rosto
                </button>
              </div>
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
                  className="rounded-sm shadow-xl mx-auto"
                  style={{
                    background: 'var(--folha-bg, #ffffff)',
                    color: 'var(--folha-texto, #000000)',
                    width: '210mm',
                    maxWidth: '100%',
                    minHeight: '297mm',
                    padding: '18mm 16mm',
                    boxSizing: 'border-box',
                  }}
                  data-testid="sd-folha-previa"
                >
                  <div
                    dangerouslySetInnerHTML={{ __html: folha.htmlPreview }}
                  />
                </div>
              )}
            </div>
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
                estilo={estilo}
                adv={adv}
                isLight={isLight}
                clientId={clientId}
                officeId={adv?.office_id || null}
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

      {/* Rodapé ações */}
      {aba !== 'editar' && (
        <footer
          className="flex-shrink-0 flex flex-wrap items-center gap-2 px-4 py-3 border-t"
          style={{ background: barBg, borderColor: border }}
        >
          <button
            type="button"
            onClick={onGerarDeNovo}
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
    </div>
  )
}
