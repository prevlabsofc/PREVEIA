'use client'

import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { createBrowserClient } from '@supabase/ssr'
import { Check, Loader2, PanelRight, Pencil, Save } from 'lucide-react'
import { DownloadButtons, gerarPdfBlob } from '@/components/DownloadButtons'
import { AvisoCitacao } from '@/components/AvisoCitacao'
import { CitacaoNaoVerificada } from '@/components/CitacaoNaoVerificada'
import { PontosAtencaoRevisao } from '@/components/peticao/PontosAtencaoRevisao'
import { SalvarAcessoPeticao } from '@/components/peticao/SalvarAcessoPeticao'
import { criarVersao } from '@/lib/editor/versoes'
import type { RevisaoStatus } from '@/lib/documento-revisao'
import type { DadosAdvogadoPeticao, EstiloPeticao } from '@/lib/peticao-export'
import {
  chaveRascunhoPeticao,
  gravarRascunhoPeticao,
  lerRascunhoPeticao,
} from '@/lib/peticao-rascunho'
import type { Database } from '@/lib/supabase/database.types'
import { AGENT_SEGURO_DEFESO } from '@/lib/seguro-defeso/constantes'
import {
  draftParaEditor,
  isProjecaoEditorSeguroDefeso,
  textoEditavelParaSerializado,
} from '@/lib/seguro-defeso/editor-projection'
import { isSeguroDefesoStructured } from '@/lib/seguro-defeso/montar-conteudo'
import { showToast, showToastComLink } from '@/lib/ui/toast'
import {
  StatusAnimado,
  ETAPAS_GERAR_PETICAO,
} from '@/components/ui/StatusAnimado'

const PeticaoRichEditor = dynamic(
  () =>
    import('@/components/peticao/PeticaoRichEditor').then((m) => ({
      default: m.PeticaoRichEditor,
    })),
  { ssr: false, loading: () => <div className="p-6 text-xs" style={{ color: '#888' }}>Carregando editor…</div> },
)

const PeticaoPreview = dynamic(
  () =>
    import('@/components/peticao/PeticaoPreview').then((m) => ({
      default: m.PeticaoPreview,
    })),
  { ssr: false, loading: () => <div className="p-6 text-xs" style={{ color: '#888' }}>Carregando prévia…</div> },
)

const PeticaoDadosCaso = dynamic(
  () =>
    import('@/components/peticao/PeticaoDadosCaso').then((m) => ({
      default: m.PeticaoDadosCaso,
    })),
  { ssr: false },
)

const PeticaoAssistente = dynamic(
  () =>
    import('@/components/peticao/PeticaoAssistente').then((m) => ({
      default: m.PeticaoAssistente,
    })),
  { ssr: false },
)

const PeticaoAvaliacao = dynamic(
  () =>
    import('@/components/peticao/PeticaoAvaliacao').then((m) => ({
      default: m.PeticaoAvaliacao,
    })),
  { ssr: false },
)

const VersoesPanel = dynamic(
  () =>
    import('@/components/editor/VersoesPanel').then((m) => ({
      default: m.VersoesPanel,
    })),
  { ssr: false },
)

const supabase = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

type SaveStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'error'

const AUTOSAVE_MS = 3000
const BREAKPOINT_PREVIEW_FIXA = 1280

type LeftTab = 'texto' | 'dados' | 'assistente' | 'avaliar' | 'versoes' | 'previa'

type Props = {
  text: string
  onChange?: (text: string) => void
  fileName?: string
  onFileNameChange?: (name: string) => void
  estilo: EstiloPeticao
  streaming?: boolean
  editable?: boolean
  isLight?: boolean
  /** Se informado, evita refetch; senão carrega de /configuracoes. */
  adv?: DadosAdvogadoPeticao | null
  corPeticao?: string
  /** Tipo do agente — aciona template dedicado no PDF (ex.: SM rural). */
  agentType?: string | null
  clientId?: string | null
  clientName?: string | null
  /** Persistir no banco (aba Documentos). */
  documentId?: string | null
  onSaved?: (payload: { title: string; content: string }) => void
  /**
   * @deprecated Preferir o layout automático (&lt;1280px → prévia em aba).
   * Mantido por compatibilidade: `tabs` força prévia em aba.
   */
  layoutMode?: 'split' | 'tabs'
  /**
   * Alerta amarelo (ex.: ausência de prova rural). Só exibe se informado.
   * Não altera o layout geral — faixa discreta acima do editor.
   */
  alertaAmarelo?: string | null
  /** Dados do formulário que geraram a petição (aba Dados do caso). */
  formData?: Record<string, string> | null
  /** Snapshot persistido em documents.form_data. */
  formSnapshot?: Record<string, unknown> | null
  onFormDataChange?: (data: Record<string, string>) => void
  /** Regeneração completa (opção secundária). */
  onGerarDeNovo?: () => void
  gerandoDeNovo?: boolean
  /** Status inicial da revisão pós-geração (Prompt M). */
  revisaoStatus?: RevisaoStatus | null
  /** Layout da tela de resultado SD: Word-like, prévia off, painel direito recolhido. */
  modoResultadoSd?: boolean
  /** Notifica o pai quando um documentId é criado no Salvar. */
  onDocumentIdChange?: (id: string) => void
  /** Preenche a altura do container (modal tela cheia): cabeçalho fixo, scroll só no editor/prévia. */
  fillHeight?: boolean
}

function formatarHoraSalvo(d: Date): string {
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

function usePreviewFixa() {
  const [fixa, setFixa] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia(`(min-width: ${BREAKPOINT_PREVIEW_FIXA}px)`)
    const apply = () => setFixa(mq.matches)
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [])
  return fixa
}

/**
 * Área Documento: abas (Texto / Dados / Assistente) + prévia PDF, rename, autosave.
 * Edições do usuário têm prioridade; localStorage é fallback se o backend falhar.
 */
export function PeticaoEditorComPreview({
  text,
  onChange,
  fileName = 'peticao-marple',
  onFileNameChange,
  estilo,
  streaming,
  editable = true,
  isLight,
  adv: advProp,
  corPeticao,
  agentType = null,
  clientId = null,
  clientName = null,
  documentId = null,
  onSaved,
  layoutMode = 'split',
  alertaAmarelo = null,
  formData = null,
  formSnapshot = null,
  onFormDataChange,
  onGerarDeNovo,
  gerandoDeNovo = false,
  revisaoStatus: revisaoStatusProp = null,
  modoResultadoSd = false,
  onDocumentIdChange,
  fillHeight = false,
}: Props) {
  const [revisaoStatus, setRevisaoStatus] = useState<RevisaoStatus | null>(
    revisaoStatusProp,
  )
  useEffect(() => {
    if (revisaoStatusProp) setRevisaoStatus(revisaoStatusProp)
  }, [revisaoStatusProp])
  const [advLoaded, setAdvLoaded] = useState<DadosAdvogadoPeticao>({})
  const [leftTab, setLeftTab] = useState<LeftTab>('texto')
  const storageRef = useRef(text)
  const [draft, setDraft] = useState(() =>
    agentType === AGENT_SEGURO_DEFESO || isSeguroDefesoStructured(text)
      ? draftParaEditor(text)
      : text,
  )
  const [titleDraft, setTitleDraft] = useState(fileName)
  const [editingTitle, setEditingTitle] = useState(false)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
  const [salvoEm, setSalvoEm] = useState<Date | null>(null)
  const [dadosDirty, setDadosDirty] = useState(false)
  const [dadosLocais, setDadosLocais] = useState<Record<string, string>>(formData || {})
  const [ajustandoIndice, setAjustandoIndice] = useState<number | null>(null)
  const [lawyerId, setLawyerId] = useState<string | null>(null)
  const [officeId, setOfficeId] = useState<string | null>(null)
  const [refreshVersoes, setRefreshVersoes] = useState(0)
  const [mostrarPrevia, setMostrarPrevia] = useState(false)
  const [painelDireitoAberto, setPainelDireitoAberto] = useState(false)
  const [modoVisao, setModoVisao] = useState<'documento' | 'pdf'>('documento')
  const [pdfUrl, setPdfUrl] = useState<string | null>(null)
  const [pdfGerando, setPdfGerando] = useState(false)
  const [pdfErro, setPdfErro] = useState<string | null>(null)
  const [pdfReloadKey, setPdfReloadKey] = useState(0)
  const pdfUrlRef = useRef<string | null>(null)
  const [docIdLocal, setDocIdLocal] = useState<string | null>(documentId)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const titleInputRef = useRef<HTMLInputElement>(null)
  const hydratedRef = useRef(false)
  const lastVersaoContent = useRef<string>('')

  const previewFixaMedia = usePreviewFixa()
  const previewFixa =
    modoResultadoSd || layoutMode === 'tabs'
      ? false
      : previewFixaMedia

  const draftKey = chaveRascunhoPeticao({
    documentId: docIdLocal,
    clientId,
    agentType,
    fileName,
  })

  const ehSd =
    agentType === AGENT_SEGURO_DEFESO ||
    isSeguroDefesoStructured(text) ||
    isProjecaoEditorSeguroDefeso(draft)

  function toStorage(editorText: string): string {
    if (!ehSd) return editorText
    if (isSeguroDefesoStructured(editorText) && !isProjecaoEditorSeguroDefeso(editorText)) {
      return editorText
    }
    return textoEditavelParaSerializado(editorText, storageRef.current)
  }

  function toEditorView(storageOrProj: string): string {
    if (!ehSd && !isSeguroDefesoStructured(storageOrProj)) return storageOrProj
    return draftParaEditor(storageOrProj)
  }

  useEffect(() => {
    setDocIdLocal(documentId)
  }, [documentId])

  useEffect(() => {
    storageRef.current = isSeguroDefesoStructured(text)
      ? text
      : ehSd
        ? toStorage(draft)
        : text
    setDraft(toEditorView(text))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sincroniza quando o pai troca o storage
  }, [text])

  useEffect(() => {
    setTitleDraft(fileName)
  }, [fileName])

  useEffect(() => {
    if (formData) setDadosLocais(formData)
  }, [formData])

  // Restaura rascunho local (fallback) — só em documento persistido.
  useEffect(() => {
    if (streaming || hydratedRef.current) return
    hydratedRef.current = true
    if (!documentId) return
    const local = lerRascunhoPeticao(draftKey)
    if (!local?.content?.trim()) return
    const externo = (text || '').trim()
    if (local.content === externo) return
    if (local.updatedAt > Date.now() - 1000 * 60 * 60 * 24) {
      setDraft(local.content)
      onChange?.(local.content)
      if (local.title && local.title !== fileName) {
        setTitleDraft(local.title)
        onFileNameChange?.(local.title)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hidrata 1x por chave
  }, [draftKey, streaming, documentId])

  useEffect(() => {
    if (editingTitle) titleInputRef.current?.focus()
  }, [editingTitle])

  useEffect(() => {
    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) return
      setLawyerId(user.id)
      const { data } = await supabase
        .from('lawyers')
        .select('*')
        .eq('id', user.id)
        .maybeSingle()
      if (!advProp) setAdvLoaded((data || {}) as DadosAdvogadoPeticao)
      const oid =
        (data as { office_id?: string | null } | null)?.office_id || null
      setOfficeId(oid)
    }
    void load()
  }, [advProp])

  useEffect(() => {
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current)
    }
  }, [])

  useEffect(() => {
    function flush() {
      if (streaming) return
      gravarRascunhoPeticao(draftKey, { title: titleDraft, content: draft })
    }
    function onVis() {
      if (document.visibilityState === 'hidden') flush()
    }
    window.addEventListener('beforeunload', flush)
    document.addEventListener('visibilitychange', onVis)
    return () => {
      window.removeEventListener('beforeunload', flush)
      document.removeEventListener('visibilitychange', onVis)
      flush()
    }
  }, [draft, titleDraft, draftKey, streaming])

  // Se a prévia volta a ser coluna, sai da aba prévia
  useEffect(() => {
    if (previewFixa && leftTab === 'previa') setLeftTab('texto')
  }, [previewFixa, leftTab])

  const adv = advProp || advLoaded
  const ehSm =
    agentType === 'salario-maternidade-rural' ||
    draft.includes('<<<SM_RURAL_V2>>>') ||
    Boolean(formData || formSnapshot)

  async function persist(
    nextTitle: string,
    nextEditorContent: string,
    opts?: { gravarVersao?: boolean; toast?: boolean },
  ) {
    if (streaming) return
    const storageContent = toStorage(nextEditorContent)
    storageRef.current = storageContent
    gravarRascunhoPeticao(draftKey, {
      title: nextTitle,
      content: storageContent,
    })

    const titulo = nextTitle.trim() || 'Petição'
    setSaveStatus('saving')
    onFileNameChange?.(nextTitle)
    onChange?.(storageContent)

    let id = docIdLocal
    if (!id) {
      try {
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
            content: storageContent,
            title: titulo,
            agent_type: agentType,
            client_id: clientId,
            client_name: clientName,
          }),
        })
        const data = (await res.json().catch(() => ({}))) as {
          document_id?: string
          error?: string
          detalhe?: string
        }
        if (!res.ok || !data.document_id) {
          setSaveStatus('error')
          if (opts?.toast) {
            showToast(data.detalhe || data.error || 'Erro ao salvar', 'erro')
          }
          onSaved?.({ title: titulo, content: storageContent })
          return
        }
        id = data.document_id
        setDocIdLocal(id)
        onDocumentIdChange?.(id)
      } catch {
        setSaveStatus('error')
        if (opts?.toast) showToast('Erro ao salvar', 'erro')
        onSaved?.({ title: titulo, content: storageContent })
        return
      }
    } else {
      const { error } = await supabase
        .from('documents')
        .update({
          title: titulo,
          content: storageContent,
        })
        .eq('id', id)

      if (error) {
        setSaveStatus('error')
        if (opts?.toast) showToast('Erro ao salvar', 'erro')
        return
      }
    }

    const agora = new Date()
    setSalvoEm(agora)
    setSaveStatus('saved')
    onSaved?.({ title: titulo, content: storageContent })
    if (opts?.toast) {
      showToastComLink({
        msg: 'Salvo em Meus documentos',
        linkLabel: 'Abrir',
        href: '/documentos',
        tipo: 'ok',
      })
    }
    window.setTimeout(() => setSaveStatus((s) => (s === 'saved' ? 'idle' : s)), 4000)

    if (
      opts?.gravarVersao &&
      lawyerId &&
      id &&
      storageContent.trim() &&
      storageContent !== lastVersaoContent.current
    ) {
      lastVersaoContent.current = storageContent
      void criarVersao({
        document_id: id,
        lawyer_id: lawyerId,
        office_id: officeId,
        conteudo: storageContent,
        origem: 'manual',
        rotulo: `Salvo ${agora.toLocaleString('pt-BR')}`,
      }).then(() => setRefreshVersoes((n) => n + 1))
    }
  }

  function scheduleSave(nextTitle: string, nextEditorContent: string) {
    if (streaming) return
    setSaveStatus('dirty')
    gravarRascunhoPeticao(draftKey, {
      title: nextTitle,
      content: toStorage(nextEditorContent),
    })
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      void persist(nextTitle, nextEditorContent)
    }, AUTOSAVE_MS)
  }

  function handleEdit(v: string) {
    setDraft(v)
    const storage = toStorage(v)
    storageRef.current = storage
    onChange?.(storage)
    scheduleSave(titleDraft, v)
  }

  function commitTitle(raw: string) {
    const next = (raw || '').trim() || 'peticao'
    setTitleDraft(next)
    setEditingTitle(false)
    onFileNameChange?.(next)
    scheduleSave(next, draft)
  }

  async function salvarAgora() {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    await persist(titleDraft, draft, { gravarVersao: true, toast: true })
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        void salvarAgora()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [titleDraft, draft, docIdLocal])

  useEffect(() => {
    function onBeforeUnload(e: BeforeUnloadEvent) {
      if (saveStatus !== 'dirty') return
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [saveStatus])

  function handleFormDataChange(data: Record<string, string>) {
    setDadosLocais(data)
    onFormDataChange?.(data)
  }

  const statusLabel =
    saveStatus === 'dirty'
      ? 'Não salvo'
      : saveStatus === 'saving'
        ? 'Salvando…'
        : saveStatus === 'saved' && salvoEm
          ? `Salvo ✓ às ${formatarHoraSalvo(salvoEm)}`
          : saveStatus === 'saved'
            ? 'Salvo ✓'
            : saveStatus === 'error'
              ? 'Erro ao salvar — rascunho local mantido'
              : null

  const textoDirty = saveStatus === 'dirty' || saveStatus === 'saving'
  const tabs: Array<{ id: LeftTab; label: string; dirty?: boolean; hide?: boolean }> = [
    { id: 'texto', label: 'Texto', dirty: textoDirty },
    {
      id: 'dados',
      label: 'Dados do caso',
      dirty: dadosDirty,
      hide: !ehSm || (modoResultadoSd && !painelDireitoAberto),
    },
    {
      id: 'assistente',
      label: 'Assistente',
      hide: modoResultadoSd && !painelDireitoAberto,
    },
    {
      id: 'avaliar',
      label: 'Avaliar',
      hide: modoResultadoSd && !painelDireitoAberto,
    },
    { id: 'versoes', label: 'Versões', hide: !docIdLocal },
    {
      id: 'previa',
      label: 'Prévia',
      hide: previewFixa || (modoResultadoSd && !mostrarPrevia),
    },
  ]

  const abaPrevia = leftTab === 'previa'
  const showEditorPane = !abaPrevia
  const showPreviewPane =
    (previewFixa && !modoResultadoSd) ||
    (abaPrevia && (!modoResultadoSd || mostrarPrevia))
  const previewTextStorage = ehSd ? toStorage(draft) : draft

  useEffect(() => {
    return () => {
      if (pdfUrlRef.current) {
        URL.revokeObjectURL(pdfUrlRef.current)
        pdfUrlRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    if (modoVisao !== 'pdf') return
    let cancel = false
    setPdfGerando(true)
    setPdfErro(null)
    ;(async () => {
      try {
        const blob = await gerarPdfBlob(
          previewTextStorage,
          adv,
          estilo,
          agentType,
        )
        if (cancel) return
        if (pdfUrlRef.current) URL.revokeObjectURL(pdfUrlRef.current)
        const url = URL.createObjectURL(blob)
        pdfUrlRef.current = url
        setPdfUrl(url)
      } catch (err) {
        if (cancel) return
        console.error('Falha ao gerar PDF na visão:', err)
        setPdfErro(
          err instanceof Error && err.message
            ? err.message
            : 'Não foi possível gerar o PDF.',
        )
        setPdfUrl(null)
      } finally {
        if (!cancel) setPdfGerando(false)
      }
    })()
    return () => {
      cancel = true
    }
  }, [modoVisao, previewTextStorage, adv, estilo, agentType, pdfReloadKey])

  return (
    <div
      className={
        fillHeight
          ? 'flex flex-col h-full min-h-0 mt-0'
          : 'mt-4'
      }
    >
      <div className={`mb-3 space-y-2 ${fillHeight ? 'flex-shrink-0' : ''}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            {editingTitle && editable && !streaming ? (
              <input
                ref={titleInputRef}
                id="doc-titulo"
                name="titulo_documento"
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={() => commitTitle(titleDraft)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    commitTitle(titleDraft)
                  }
                  if (e.key === 'Escape') {
                    e.preventDefault()
                    setTitleDraft(fileName)
                    setEditingTitle(false)
                  }
                }}
                aria-label="Nome do documento"
                className="input-glass px-3 text-sm font-bold w-full"
                style={{ height: 40 }}
                spellCheck={true}
                autoComplete="off"
              />
            ) : (
              <button
                type="button"
                disabled={!editable || Boolean(streaming)}
                onClick={() => setEditingTitle(true)}
                className="flex items-start gap-2 w-full min-w-0 text-left group"
                title="Renomear documento"
              >
                <span
                  className="text-sm font-bold leading-snug break-words"
                  style={{ color: isLight ? '#1E1E1E' : '#fff' }}
                >
                  {titleDraft || 'Petição'}
                </span>
                {editable && !streaming && (
                  <Pencil
                    size={12}
                    className="flex-shrink-0 mt-1 opacity-60 group-hover:opacity-100"
                    style={{ color: '#D4AF37' }}
                    aria-hidden
                  />
                )}
              </button>
            )}
            <p className="text-[11px] mt-1.5 leading-snug" style={{ color: isLight ? '#6B7280' : '#888' }}>
              Edite o texto e o nome sem regerar. Autosave grava no banco.
            </p>
            {statusLabel && (
              <span
                className="text-[11px] inline-flex items-center gap-1 mt-1"
                style={{
                  color:
                    saveStatus === 'error'
                      ? '#EF4444'
                      : saveStatus === 'saved'
                        ? '#22C55E'
                        : '#D4AF37',
                }}
                aria-live="polite"
              >
                {saveStatus === 'saving' && <Loader2 size={11} className="animate-spin" />}
                {saveStatus === 'saved' && <Check size={11} />}
                {statusLabel}
              </span>
            )}
          </div>

          <div className="flex gap-2 items-center flex-shrink-0 flex-wrap justify-end">
          {modoResultadoSd && (
            <>
              <button
                type="button"
                onClick={() => {
                  setMostrarPrevia((v) => {
                    const next = !v
                    if (next) setLeftTab('previa')
                    else setLeftTab('texto')
                    return next
                  })
                }}
                className="px-3 py-1.5 rounded-lg text-[11px] font-medium"
                style={{
                  border: isLight ? '1px solid #E5E5E5' : '1px solid rgba(255,255,255,0.12)',
                  color: isLight ? '#666' : '#999',
                }}
              >
                {mostrarPrevia ? 'Ocultar prévia' : 'Mostrar prévia'}
              </button>
              <button
                type="button"
                onClick={() => setPainelDireitoAberto((v) => !v)}
                className="px-3 py-1.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1"
                style={{
                  border: isLight ? '1px solid #E5E5E5' : '1px solid rgba(255,255,255,0.12)',
                  color: isLight ? '#666' : '#999',
                }}
              >
                <PanelRight size={12} />
                {painelDireitoAberto ? 'Ocultar painel' : 'Dados / Assistente'}
              </button>
            </>
          )}
          {editable && !streaming && (
            <button
              type="button"
              onClick={() => void salvarAgora()}
              disabled={saveStatus === 'saving'}
              className="px-3 py-1.5 rounded-lg text-xs font-bold transition-all hover:opacity-90 inline-flex items-center gap-1.5"
              style={{
                background: '#D4AF37',
                color: '#18213A',
              }}
            >
              {saveStatus === 'saving' ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <Save size={13} />
              )}
              {saveStatus === 'saving' ? 'Salvando…' : 'Salvar'}
            </button>
          )}

          <button
            type="button"
            onClick={() => navigator.clipboard.writeText(draft)}
            className="px-3 py-1.5 rounded-lg text-xs font-medium transition-all hover:bg-white/5"
            style={{ border: '1px solid rgba(255,255,255,0.1)', color: '#888' }}
          >
            Copiar
          </button>
          <div
            className="inline-flex rounded-lg overflow-hidden text-xs font-bold"
            role="group"
            aria-label="Modo de visualização"
            style={{ border: '1px solid rgba(212,175,55,0.35)' }}
          >
            <button
              type="button"
              onClick={() => setModoVisao('documento')}
              className="px-3 py-1.5 transition-colors"
              style={{
                background:
                  modoVisao === 'documento' ? '#D4AF37' : 'transparent',
                color: modoVisao === 'documento' ? '#18213A' : '#D4AF37',
              }}
            >
              Documento
            </button>
            <button
              type="button"
              onClick={() => setModoVisao('pdf')}
              className="px-3 py-1.5 transition-colors"
              style={{
                background: modoVisao === 'pdf' ? '#D4AF37' : 'transparent',
                color: modoVisao === 'pdf' ? '#18213A' : '#D4AF37',
              }}
            >
              PDF
            </button>
          </div>
          <DownloadButtons
            text={previewTextStorage}
            fileName={titleDraft}
            estiloOverride={estilo}
            advOverride={adv}
            pedirConfirmacaoDados
            agentType={agentType}
            previewFirst={false}
            documentId={docIdLocal}
            revisaoStatus={docIdLocal ? revisaoStatus : null}
            labelPdf="Baixar PDF"
            labelDocx="Baixar em Word (.docx)"
            onTentarDeNovo={() => {
              if (!docIdLocal) return
              void fetch('/api/revisao-documento', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ documentId: docIdLocal }),
              }).then(() => setRevisaoStatus('em_revisao'))
            }}
          />
          {onGerarDeNovo && (
            <button
              type="button"
              onClick={onGerarDeNovo}
              disabled={gerandoDeNovo || Boolean(streaming)}
              className="text-[11px] px-2.5 py-1.5 rounded-lg opacity-80 hover:opacity-100"
              style={{
                border: isLight ? '1px solid #E5E5E5' : '1px solid rgba(255,255,255,0.12)',
                color: isLight ? '#666' : '#999',
              }}
              title="Regenera a petição completa (custa mais tokens). Prefira Ajustar com IA no trecho."
            >
              {gerandoDeNovo ? 'Gerando…' : 'Gerar de novo'}
            </button>
          )}
          </div>
        </div>
      </div>

      {modoVisao === 'pdf' ? (
        <div
          className={`rounded-xl overflow-hidden flex flex-col min-h-0 ${
            fillHeight ? 'flex-1' : ''
          }`}
          style={{
            background: '#1a1a16',
            border: '1px solid rgba(212,175,55,0.15)',
            minHeight: fillHeight ? 0 : 420,
            height: fillHeight ? '100%' : undefined,
          }}
          data-testid="documento-modo-pdf"
        >
          {pdfGerando ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6">
              <Loader2 size={28} className="animate-spin" color="#D4AF37" />
              <p className="text-sm" style={{ color: '#bbb' }}>
                Gerando preview do PDF…
              </p>
            </div>
          ) : null}
          {pdfErro && !pdfGerando ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <p className="text-sm" style={{ color: '#EF4444' }}>
                {pdfErro}
              </p>
              <button
                type="button"
                onClick={() => setPdfReloadKey((k) => k + 1)}
                className="px-3 py-1.5 rounded-lg text-xs font-bold"
                style={{ background: '#D4AF37', color: '#18213A' }}
              >
                Tentar de novo
              </button>
            </div>
          ) : null}
          {pdfUrl && !pdfErro && !pdfGerando ? (
            <iframe
              title={`PDF — ${titleDraft}`}
              src={pdfUrl}
              className="w-full h-full border-0 flex-1 min-h-0"
              style={{ background: '#525659', minHeight: 420 }}
            />
          ) : null}
        </div>
      ) : (
      <div
        className={`grid gap-3 ${
          previewFixa && showPreviewPane ? 'grid-cols-2' : 'grid-cols-1'
        } ${fillHeight ? 'flex-1 min-h-0 overflow-hidden' : ''}`}
      >
        {showEditorPane && (
          <div
            className="rounded-xl overflow-hidden flex flex-col min-h-0"
            style={{
              background: isLight ? '#fff' : '#050300',
              border: '1px solid rgba(212,175,55,0.15)',
              minHeight: fillHeight ? 0 : 320,
              height: fillHeight ? '100%' : undefined,
            }}
          >
            {alertaAmarelo ? (
              <div
                role="status"
                className="px-4 py-2.5 text-xs leading-snug"
                style={{
                  background: 'rgba(234,179,8,0.14)',
                  borderBottom: '1px solid rgba(234,179,8,0.45)',
                  color: isLight ? '#92400e' : '#fbbf24',
                }}
              >
                {alertaAmarelo}
              </div>
            ) : null}

            {/* Abas do painel esquerdo */}
            <div
              className="flex items-center gap-0 px-1 flex-shrink-0 overflow-x-auto"
              style={{
                borderBottom: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.06)',
                background: isLight ? '#FAFAFA' : 'rgba(255,255,255,0.02)',
              }}
              role="tablist"
              aria-label="Painel do editor"
            >
              {tabs
                .filter((t) => !t.hide)
                .map((t) => {
                  const active = leftTab === t.id
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setLeftTab(t.id)}
                      className="relative px-3 py-2.5 text-xs font-medium whitespace-nowrap transition-colors"
                      style={{
                        color: active ? '#D4AF37' : '#888',
                        borderBottom: active
                          ? '2px solid #D4AF37'
                          : '2px solid transparent',
                      }}
                    >
                      {t.label}
                      {t.dirty ? (
                        <span
                          className="absolute top-1.5 right-1 w-1.5 h-1.5 rounded-full"
                          style={{ background: '#D4AF37' }}
                          aria-label="Alterações não salvas"
                        />
                      ) : null}
                    </button>
                  )
                })}
            </div>

            {leftTab === 'texto' && (
              editable ? (
                <div className={fillHeight ? 'flex-1 min-h-0 overflow-hidden' : undefined}>
                <PeticaoRichEditor
                  value={draft}
                  onChange={handleEdit}
                  readOnly={Boolean(streaming)}
                  streaming={Boolean(streaming)}
                  isLight={isLight}
                  minHeight={420}
                  modoWord={true}
                  fillParent={fillHeight}
                  ajustandoIndice={ajustandoIndice}
                  onAjustarTrecho={async ({
                    trecho,
                    anterior,
                    seguinte,
                    instrucao,
                    indice,
                  }) => {
                    setAjustandoIndice(indice)
                    try {
                      const contextoMinimo = Object.entries(dadosLocais || {})
                        .filter(([, v]) => String(v || '').trim())
                        .slice(0, 14)
                        .map(([k, v]) => `${k}: ${v}`)
                        .join(' | ')
                      const res = await fetch('/api/peticao-ajustar-trecho', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          trecho,
                          anterior,
                          seguinte,
                          instrucao,
                          contextoMinimo,
                          agentType,
                        }),
                      })
                      const data = (await res.json().catch(() => ({}))) as {
                        trecho?: string
                        texto?: string
                        error?: string
                        message?: string
                        codigo?: string
                      }
                      if (!res.ok) {
                        const motivo =
                          data.message ||
                          data.error ||
                          (res.status === 401
                            ? 'Faça login para usar a IA'
                            : res.status === 429
                              ? 'Muitas requisições. Tente em 1 minuto.'
                              : 'IA indisponível ou sem saldo')
                        showToast(motivo, 'erro')
                        return null
                      }
                      return String(data.trecho || data.texto || trecho)
                    } catch (e) {
                      showToast(
                        e instanceof Error ? e.message : 'Falha de rede ao ajustar',
                        'erro',
                      )
                      return null
                    } finally {
                      setAjustandoIndice(null)
                    }
                  }}
                />
                </div>
              ) : (
                <div
                  className={`p-4 font-mono text-xs leading-relaxed overflow-auto whitespace-pre-wrap ${
                    fillHeight ? 'flex-1 min-h-0' : 'max-h-[70vh]'
                  }`}
                  style={{ color: isLight ? '#374151' : '#ccc' }}
                >
                  {draft}
                  {streaming && (
                    <span className="inline-block w-2 h-4 bg-yellow-500 ml-1 animate-pulse" />
                  )}
                </div>
              )
            )}

            {leftTab === 'dados' && ehSm && (
              <div className={fillHeight ? 'flex-1 min-h-0 overflow-auto' : undefined}>
              <PeticaoDadosCaso
                text={draft}
                onTextChange={handleEdit}
                formData={dadosLocais}
                formSnapshot={formSnapshot}
                onFormDataChange={handleFormDataChange}
                clientId={clientId}
                isLight={isLight}
                onDirtyChange={setDadosDirty}
              />
              </div>
            )}

            {leftTab === 'assistente' && (
              <div className={fillHeight ? 'flex-1 min-h-0 overflow-auto' : undefined}>
              <PeticaoAssistente
                text={draft}
                onTextChange={handleEdit}
                dadosCaso={dadosLocais}
                isLight={isLight}
              />
              </div>
            )}

            {leftTab === 'avaliar' && (
              <div className={fillHeight ? 'flex-1 min-h-0 overflow-auto' : undefined}>
              <PeticaoAvaliacao
                text={previewTextStorage}
                onTextChange={handleEdit}
                documentId={docIdLocal}
                agentType={agentType}
                dadosCaso={dadosLocais}
                isLight={isLight}
              />
              </div>
            )}

            {leftTab === 'versoes' && (
              <div
                className={`p-3 overflow-auto ${
                  fillHeight ? 'flex-1 min-h-0' : 'max-h-[70vh]'
                }`}
              >
                <VersoesPanel
                  documentId={docIdLocal}
                  lawyerId={lawyerId}
                  officeId={officeId}
                  htmlAtual={previewTextStorage}
                  refreshKey={refreshVersoes}
                  onRestaurar={(html) => {
                    storageRef.current = html
                    setDraft(toEditorView(html))
                    onChange?.(html)
                    lastVersaoContent.current = ''
                    void persist(titleDraft, toEditorView(html), {
                      gravarVersao: true,
                    })
                    setLeftTab('texto')
                  }}
                />
                <p className="mt-2 text-[11px]" style={{ color: isLight ? '#888' : '#777' }}>
                  Cada salvamento cria um snapshot. Restaurar aplica o conteúdo e gera
                  uma nova versão (o histórico não é apagado). Editor Word completo:{' '}
                  <a
                    href={docIdLocal ? `/editor?id=${docIdLocal}` : '/editor'}
                    className="underline"
                    style={{ color: '#D4AF37' }}
                  >
                    abrir no editor
                  </a>
                  .
                </p>
              </div>
            )}

            {streaming && editable && leftTab === 'texto' && (
              <div className="px-4 pb-2 space-y-1">
                <StatusAnimado
                  ativo
                  etapas={ETAPAS_GERAR_PETICAO}
                  variante="inline"
                />
                <p className="text-[10px]" style={{ color: '#888' }}>
                  A edição fica liberada ao concluir.
                </p>
              </div>
            )}
          </div>
        )}

        {showPreviewPane && (
          <div
            className="folha-mesa rounded-xl overflow-hidden flex flex-col min-h-0"
            style={{
              background: 'var(--folha-mesa)',
              border: '1px solid rgba(212,175,55,0.15)',
              minHeight: fillHeight ? 0 : 320,
              maxHeight: fillHeight ? 'none' : '70vh',
              height: fillHeight ? '100%' : undefined,
              contain: 'content',
            }}
          >
            {!previewFixa && (
              <div
                className="flex items-center gap-0 px-1 flex-shrink-0"
                style={{
                  borderBottom: '1px solid rgba(212,175,55,0.1)',
                  background: 'rgba(0,0,0,0.15)',
                }}
                role="tablist"
              >
                {tabs
                  .filter((t) => !t.hide)
                  .map((t) => {
                    const active = leftTab === t.id
                    return (
                      <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setLeftTab(t.id)}
                        className="relative px-3 py-2.5 text-xs font-medium whitespace-nowrap"
                        style={{
                          color: active ? '#D4AF37' : '#888',
                          borderBottom: active
                            ? '2px solid #D4AF37'
                            : '2px solid transparent',
                        }}
                      >
                        {t.label}
                      </button>
                    )
                  })}
              </div>
            )}
            <div
              className="px-3 py-2 text-[10px] font-bold tracking-widest flex items-center justify-between gap-2 flex-shrink-0"
              style={{
                color: 'rgba(212,175,55,0.7)',
                borderBottom: '1px solid rgba(212,175,55,0.1)',
              }}
            >
              <span>
                {streaming
                  ? 'PRÉVIA · gerando (texto ao vivo)'
                  : 'PRÉVIA · Times 12pt · espaçamento 1,5 · margens ABNT'}
              </span>
              {streaming && (
                <StatusAnimado
                  ativo
                  etapas={ETAPAS_GERAR_PETICAO}
                  variante="inline"
                  className="font-medium tracking-normal normal-case"
                />
              )}
            </div>
            <div
              className="p-3 flex-1 min-h-0"
              style={{
                contain: 'layout',
                overflowAnchor: 'none',
              }}
            >
              <PeticaoPreview
                text={previewTextStorage}
                adv={adv}
                estilo={estilo}
                corPeticao={corPeticao || adv.cor_peticao || undefined}
                agentType={agentType}
                streaming={Boolean(streaming)}
                debounceMs={150}
                streamingDebounceMs={80}
                className={
                  fillHeight
                    ? 'h-full max-h-full'
                    : 'h-full max-h-[calc(70vh-48px)]'
                }
              />
            </div>
          </div>
        )}
      </div>
      )}

      {!streaming && leftTab === 'texto' && !modoResultadoSd && !fillHeight && modoVisao === 'documento' && (
        <>
          <PontosAtencaoRevisao
            documentId={docIdLocal}
            revisaoStatus={revisaoStatus}
            isLight={isLight}
            onStatusChange={(s) => setRevisaoStatus(s)}
          />
          <CitacaoNaoVerificada
            text={previewTextStorage}
            documentId={docIdLocal}
            isLight={isLight}
            className="mt-2"
            onTextChange={handleEdit}
          />
          <AvisoCitacao text={previewTextStorage} isLight={isLight} className="mt-2" />
        </>
      )}

      {!streaming && draft.trim().length > 40 && !modoResultadoSd && !fillHeight && (
        <SalvarAcessoPeticao
          text={previewTextStorage}
          fileName={titleDraft}
          agentType={agentType}
          clientId={clientId}
          clientName={clientName}
          streaming={streaming}
          isLight={isLight}
        />
      )}
    </div>
  )
}
