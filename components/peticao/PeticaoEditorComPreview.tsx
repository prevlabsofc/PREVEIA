'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { createBrowserClient } from '@supabase/ssr'
import {
  Check,
  Copy,
  Download,
  Loader2,
  Mail,
  MoreHorizontal,
  PanelRight,
  Pencil,
  Save,
} from 'lucide-react'
import {
  DownloadButtons,
  gerarPdfBlob,
  type DownloadButtonsHandle,
} from '@/components/DownloadButtons'
import { AVISO_RESPONSABILIDADE_IA } from '@/lib/documento-revisao'
import { AvisoCitacao } from '@/components/AvisoCitacao'
import { CitacaoNaoVerificada } from '@/components/CitacaoNaoVerificada'
import { PontosAtencaoRevisao } from '@/components/peticao/PontosAtencaoRevisao'
import { BannerCamposCompletar } from '@/components/peticao/BannerCamposCompletar'
import { SalvarAcessoPeticao } from '@/components/peticao/SalvarAcessoPeticao'
import { criarVersao } from '@/lib/editor/versoes'
import {
  atualizarCamposNoHtml,
  atualizarProvasNoHtml,
  marcarCamposDadosNoHtml,
  montarHtmlFonteUnica,
} from '@/lib/editor/peticao-html-fonte'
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
import {
  chaveEditorSd,
  gravarHtmlEditorNoForm,
} from '@/lib/seguro-defeso/edicao-manual'
import { isSeguroDefesoStructured } from '@/lib/seguro-defeso/montar-conteudo'
import { showToast, showToastComLink } from '@/lib/ui/toast'
import { apiFetch } from '@/lib/erros'
import {
  StatusAnimado,
  ETAPAS_GERAR_PETICAO,
} from '@/components/ui/StatusAnimado'
import { isPecaProcessual } from '@/lib/folha-rosto/classificar'
import {
  documentoTemFolhaSalva,
  MSG_SEM_FOLHA,
} from '@/lib/folha-rosto/documentos-antigos'
import {
  CHAVE_FORM_FOLHA_DOCX_B64,
  CHAVE_FORM_FOLHA_HTML,
} from '@/lib/folha-rosto/posicao'
import { asDbPatch } from '@/lib/supabase/as-db-patch'

const PeticaoRichEditor = dynamic(
  () =>
    import('@/components/peticao/PeticaoRichEditor').then((m) => ({
      default: m.PeticaoRichEditor,
    })),
  { ssr: false, loading: () => <div className="p-6 text-xs" style={{ color: '#888' }}>Carregando editor…</div> },
)

const SdDocumentoRichEditor = dynamic(
  () =>
    import('@/components/agentes/SdDocumentoRichEditor').then((m) => ({
      default: m.SdDocumentoRichEditor,
    })),
  {
    ssr: false,
    loading: () => (
      <div className="p-6 text-xs" style={{ color: '#888' }}>
        Carregando editor…
      </div>
    ),
  },
)

const PeticaoAnexos = dynamic(
  () =>
    import('@/components/peticao/PeticaoAnexos').then((m) => ({
      default: m.PeticaoAnexos,
    })),
  { ssr: false },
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

type LeftTab =
  | 'texto'
  | 'dados'
  | 'folha'
  | 'anexos'
  | 'assistente'
  | 'avaliar'
  | 'versoes'
  | 'previa'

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
  /** HTML TipTap já persistido (documents.content_html) — fonte única com a prévia. */
  contentHtml?: string | null
  /** Dispara avaliação automática ao montar (pós-geração). */
  autoAvaliar?: boolean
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
  contentHtml: contentHtmlProp = null,
  autoAvaliar = false,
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
  const [htmlEditado, setHtmlEditado] = useState<string>(() =>
    String(contentHtmlProp || '').trim(),
  )
  const [mostrarEstruturaHtml, setMostrarEstruturaHtml] = useState(false)
  const [htmlSeedKey, setHtmlSeedKey] = useState(0)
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
  const [gerandoFolha, setGerandoFolha] = useState(false)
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
    // Nova geração: reseeda HTML a partir do documento montado
    if (!String(contentHtmlProp || '').trim()) {
      setHtmlEditado('')
      setHtmlSeedKey((k) => k + 1)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sincroniza quando o pai troca o storage
  }, [text])

  useEffect(() => {
    const h = String(contentHtmlProp || '').trim()
    if (h) setHtmlEditado(h)
  }, [contentHtmlProp])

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

  const mostrarAbaFolha = useMemo(() => {
    const t = String(agentType || '').trim().toLowerCase()
    if (!t) return false
    return t.includes('salario-maternidade') || isPecaProcessual(t)
  }, [agentType])

  const temFolhaSalva = documentoTemFolhaSalva(dadosLocais)
  const htmlFolhaSalva = String(
    dadosLocais[CHAVE_FORM_FOLHA_HTML] ||
      dadosLocais.folha_rosto_html ||
      '',
  ).trim()

  const previewTextStorage = ehSd ? toStorage(draft) : draft

  const htmlFonteUnica = useMemo(() => {
    if (htmlEditado.trim()) return htmlEditado
    return montarHtmlFonteUnica({
      text: previewTextStorage,
      adv,
      estilo,
      agentType,
      contentHtmlSalvo: contentHtmlProp,
      sexoParteAutora: dadosLocais.sexo || dadosLocais.sexo_parte_autora || null,
      nomeCliente:
        clientName ||
        dadosLocais.nome ||
        dadosLocais.nome_completo ||
        null,
    })
    // htmlSeedKey força remonte após nova geração
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    htmlEditado,
    previewTextStorage,
    adv,
    estilo,
    agentType,
    contentHtmlProp,
    dadosLocais.sexo,
    dadosLocais.sexo_parte_autora,
    dadosLocais.nome,
    dadosLocais.nome_completo,
    clientName,
    htmlSeedKey,
  ])

  const usarEditorHtml = Boolean(!streaming && editable && htmlFonteUnica.trim())

  async function salvarHtmlPeticao(html: string) {
    const marcado = marcarCamposDadosNoHtml(html, dadosLocais)
    setHtmlEditado(marcado)
    setSaveStatus('dirty')
    if (docIdLocal) {
      const { error } = await supabase
        .from('documents')
        .update({
          content_html: marcado,
          editado_manualmente: true,
        })
        .eq('id', docIdLocal)
      if (error) {
        setSaveStatus('error')
        showToast('Erro ao salvar o texto editado', 'erro')
        return
      }
      void fetch(`/api/documentos/${docIdLocal}/pdf`, { method: 'DELETE' }).catch(
        () => {},
      )
    }
    if (onFormDataChange) {
      const nextForm = gravarHtmlEditorNoForm(
        { ...dadosLocais, [chaveEditorSd('html_peticao')]: marcado },
        'peticao',
        marcado,
      )
      setDadosLocais(nextForm)
      onFormDataChange(nextForm)
    }
    setSaveStatus('saved')
    setSalvoEm(new Date())
    window.setTimeout(() => setSaveStatus((s) => (s === 'saved' ? 'idle' : s)), 4000)
  }

  function aplicarDadosNoTexto(updates: Record<string, string>) {
    const base = htmlEditado.trim() || htmlFonteUnica
    const next = atualizarCamposNoHtml(base, updates)
    setHtmlEditado(next)
    void salvarHtmlPeticao(next)
  }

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
        const res = await apiFetch('/api/documento-acesso', {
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
      // Invalida PDF cacheado no Storage (conteúdo mudou).
      void fetch(`/api/documentos/${id}/pdf`, { method: 'DELETE' }).catch(() => {})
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
      ? 'Alterações não salvas'
      : saveStatus === 'saving'
        ? 'Salvando…'
        : saveStatus === 'saved' && salvoEm
          ? `Salvo às ${formatarHoraSalvo(salvoEm)}`
          : saveStatus === 'saved'
            ? 'Salvo'
            : saveStatus === 'error'
              ? 'Erro ao salvar — rascunho local mantido'
              : null

  const downloadRef = useRef<DownloadButtonsHandle | null>(null)
  const menuMaisMobileRef = useRef<HTMLDivElement | null>(null)
  const menuMaisDesktopRef = useRef<HTMLDivElement | null>(null)
  const [menuMaisAberto, setMenuMaisAberto] = useState(false)
  const [sheetDownloadAberto, setSheetDownloadAberto] = useState(false)
  const [incluirLogo, setIncluirLogo] = useState(true)
  const [baixandoUi, setBaixandoUi] = useState(false)
  const [emailRapidoAberto, setEmailRapidoAberto] = useState(false)
  const [emailDestinoBarra, setEmailDestinoBarra] = useState('')
  const [enviandoEmailBarra, setEnviandoEmailBarra] = useState(false)

  useEffect(() => {
    if (!menuMaisAberto) return
    function onDoc(e: MouseEvent) {
      const t = e.target as Node
      if (
        menuMaisMobileRef.current?.contains(t) ||
        menuMaisDesktopRef.current?.contains(t)
      ) {
        return
      }
      setMenuMaisAberto(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [menuMaisAberto])

  async function copiarTexto() {
    try {
      await navigator.clipboard.writeText(draft)
      showToast('Copiado', 'ok')
    } catch {
      showToast('Não foi possível copiar', 'erro')
    }
  }

  async function baixarWord() {
    setBaixandoUi(true)
    try {
      await downloadRef.current?.baixarDocx()
    } catch {
      showToast('Falha ao baixar Word', 'erro')
    } finally {
      setBaixandoUi(false)
    }
  }

  async function baixarPdf() {
    setBaixandoUi(true)
    try {
      await downloadRef.current?.baixarPdf()
    } catch {
      showToast('Falha ao baixar PDF', 'erro')
    } finally {
      setBaixandoUi(false)
    }
  }

  async function enviarEmailBarra() {
    const to = emailDestinoBarra.trim()
    if (!to) {
      showToast('Informe o e-mail', 'erro')
      return
    }
    setEnviandoEmailBarra(true)
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession()
      const token = session?.access_token
      const resAcesso = await apiFetch('/api/documento-acesso', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          content: previewTextStorage,
          title: titleDraft.replace(/-/g, ' '),
          agent_type: agentType,
          client_id: clientId,
          client_name: clientName,
          document_id: docIdLocal,
        }),
      })
      const dataAcesso = (await resAcesso.json().catch(() => ({}))) as {
        url?: string
        document_id?: string
        error?: string
      }
      if (!resAcesso.ok || !dataAcesso.url) {
        showToast('Não foi possível gerar o link de acesso', 'erro')
        return
      }
      if (dataAcesso.document_id && dataAcesso.document_id !== docIdLocal) {
        setDocIdLocal(dataAcesso.document_id)
        onDocumentIdChange?.(dataAcesso.document_id)
      }
      const res = await apiFetch('/api/documento-acesso/enviar-email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          to,
          url: dataAcesso.url,
          title: titleDraft.replace(/-/g, ' '),
          content: previewTextStorage,
          anexarDocx: true,
          escritorio: adv.office_name || adv.name || 'Marple',
        }),
      })
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        mensagem?: string
        erro?: string
        error?: string
      }
      if (!res.ok || data.ok === false) {
        showToast(data.erro || data.error || 'Não foi possível enviar o e-mail.', 'erro')
        return
      }
      showToast(data.mensagem || 'E-mail enviado', 'ok')
      setEmailRapidoAberto(false)
      setEmailDestinoBarra('')
    } catch {
      showToast('Falha de rede ao enviar e-mail', 'erro')
    } finally {
      setEnviandoEmailBarra(false)
    }
  }

  const btnBarraBase =
    'inline-flex items-center justify-center gap-2 rounded-xl text-[15px] font-bold transition-all disabled:opacity-60'
  const btnBarraStyle = {
    minHeight: 44,
    paddingLeft: 16,
    paddingRight: 16,
  } as const

  async function docxBlobParaBase64(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => {
        const dataUrl = String(reader.result || '')
        const i = dataUrl.indexOf(',')
        resolve(i >= 0 ? dataUrl.slice(i + 1) : dataUrl)
      }
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(blob)
    })
  }

  async function gerarFolhaRostoAgora() {
    if (gerandoFolha) return
    setGerandoFolha(true)
    try {
      const payloadBase = {
        formData: dadosLocais,
        documentId: docIdLocal || undefined,
        agentType: agentType || undefined,
      }

      const resDocx = await apiFetch('/api/folha-rosto', {
        longRunning: true,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payloadBase, previewOnly: false }),
      })
      const ctDocx = resDocx.headers.get('content-type') || ''
      if (ctDocx.includes('application/json')) {
        const err = (await resDocx.json().catch(() => ({}))) as {
          erro?: string
          error?: string
        }
        showToast(
          err.erro ||
            err.error ||
            'Não foi possível gerar a folha de rosto',
          'erro',
        )
        return
      }
      if (!resDocx.ok) {
        showToast(
          `Falha ao gerar folha de rosto (HTTP ${resDocx.status})`,
          'erro',
        )
        return
      }
      const blob = await resDocx.blob()
      if (!blob.size) {
        showToast('Folha de rosto vazia no servidor', 'erro')
        return
      }

      let html = htmlFolhaSalva
      const resPreview = await apiFetch('/api/folha-rosto', {
        longRunning: true,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payloadBase, previewOnly: true }),
      })
      if (resPreview.ok) {
        const prev = (await resPreview.json().catch(() => ({}))) as {
          htmlPreview?: string
        }
        const h = String(prev.htmlPreview || '').trim()
        if (h) html = h
      }

      const b64 = await docxBlobParaBase64(blob)
      const patch: Record<string, string> = {
        [CHAVE_FORM_FOLHA_DOCX_B64]: b64,
      }
      if (html) patch[CHAVE_FORM_FOLHA_HTML] = html

      const nextForm = { ...dadosLocais, ...patch }
      if (docIdLocal) {
        const { error } = await supabase
          .from('documents')
          .update(
            asDbPatch<'documents'>({ form_data: nextForm }) as never,
          )
          .eq('id', docIdLocal)
        if (error) {
          showToast('Folha gerada, mas falhou ao salvar no documento', 'erro')
          return
        }
      }
      setDadosLocais(nextForm)
      onFormDataChange?.(nextForm)
      showToast('Folha de rosto gerada e salva', 'ok')
    } catch {
      showToast('Falha de rede ao gerar a folha de rosto', 'erro')
    } finally {
      setGerandoFolha(false)
    }
  }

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
      id: 'folha',
      label: 'Folha de rosto',
      hide:
        !mostrarAbaFolha || (modoResultadoSd && !painelDireitoAberto),
    },
    {
      id: 'anexos',
      label: 'Anexos',
      hide: modoResultadoSd && !painelDireitoAberto,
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
        {/* Mobile compacto */}
        <div className="md:hidden">
          <div className="flex items-center gap-2" style={{ gap: 8 }}>
            <div className="min-w-0 flex-1">
              {editingTitle && editable && !streaming ? (
                <input
                  ref={titleInputRef}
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
                  className="input-glass px-3 text-[15px] font-bold w-full"
                  style={{ minHeight: 44 }}
                  autoComplete="off"
                />
              ) : (
                <button
                  type="button"
                  disabled={!editable || Boolean(streaming)}
                  onClick={() => setEditingTitle(true)}
                  className="flex items-center gap-2 w-full min-w-0 text-left min-h-[44px]"
                >
                  <span
                    className="text-[15px] font-bold truncate"
                    style={{ color: isLight ? '#1E1E1E' : '#fff' }}
                  >
                    {titleDraft || 'Petição'}
                  </span>
                  {editable && !streaming && (
                    <Pencil size={18} className="flex-shrink-0 opacity-70" style={{ color: '#D4AF37' }} />
                  )}
                </button>
              )}
            </div>
            {editable && !streaming && (
              <button
                type="button"
                onClick={() => void salvarAgora()}
                disabled={saveStatus === 'saving'}
                className={btnBarraBase}
                style={{ ...btnBarraStyle, background: '#D4AF37', color: '#18213A' }}
              >
                {saveStatus === 'saving' ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <Save size={18} />
                )}
                Salvar
              </button>
            )}
            <button
              type="button"
              onClick={() => setSheetDownloadAberto(true)}
              disabled={baixandoUi}
              aria-label="Baixar"
              className={btnBarraBase}
              style={{
                minHeight: 44,
                minWidth: 44,
                paddingLeft: 12,
                paddingRight: 12,
                border: isLight ? '1px solid #E5E5E5' : '1px solid rgba(255,255,255,0.12)',
                color: isLight ? '#333' : '#eee',
              }}
            >
              {baixandoUi ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />}
            </button>
            <div className="relative flex-shrink-0" ref={menuMaisMobileRef}>
              <button
                type="button"
                onClick={() => setMenuMaisAberto((v) => !v)}
                aria-label="Mais opções"
                aria-expanded={menuMaisAberto}
                className={btnBarraBase}
                style={{
                  minHeight: 44,
                  minWidth: 44,
                  border: isLight ? '1px solid #E5E5E5' : '1px solid rgba(255,255,255,0.12)',
                  color: isLight ? '#333' : '#eee',
                }}
              >
                <MoreHorizontal size={18} />
              </button>
              {menuMaisAberto ? (
                <div
                  role="menu"
                  className="absolute right-0 mt-1 z-30 min-w-[220px] rounded-xl py-1 shadow-lg"
                  style={{
                    background: isLight ? '#fff' : '#1a1a1a',
                    border: isLight ? '1px solid #E5E5E5' : '1px solid rgba(255,255,255,0.12)',
                  }}
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuMaisAberto(false)
                      void copiarTexto()
                    }}
                    className="w-full text-left px-4 py-3 text-[15px] inline-flex items-center gap-2"
                    style={{ color: isLight ? '#111' : '#eee', minHeight: 44 }}
                  >
                    <Copy size={18} /> Copiar texto
                  </button>
                  <label
                    className="w-full px-4 py-3 text-[15px] inline-flex items-center gap-2 cursor-pointer"
                    style={{ color: isLight ? '#111' : '#eee', minHeight: 44 }}
                  >
                    <input
                      type="checkbox"
                      checked={incluirLogo}
                      onChange={(e) => {
                        setIncluirLogo(e.target.checked)
                        downloadRef.current?.setIncluirLogo(e.target.checked)
                      }}
                    />
                    Incluir logo
                  </label>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuMaisAberto(false)
                      setEmailRapidoAberto(true)
                    }}
                    className="w-full text-left px-4 py-3 text-[15px] inline-flex items-center gap-2"
                    style={{ color: isLight ? '#111' : '#eee', minHeight: 44 }}
                  >
                    <Mail size={18} /> Enviar por e-mail
                  </button>
                  {onGerarDeNovo ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuMaisAberto(false)
                        onGerarDeNovo()
                      }}
                      disabled={gerandoDeNovo || Boolean(streaming)}
                      className="w-full text-left px-4 py-3 text-[15px] disabled:opacity-60"
                      style={{ color: isLight ? '#111' : '#eee', minHeight: 44 }}
                    >
                      {gerandoDeNovo ? 'Gerando…' : 'Gerar de novo'}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
          {statusLabel ? (
            <p
              className="text-[12px] mt-1"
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
              {statusLabel}
            </p>
          ) : null}
        </div>

        {/* Desktop */}
        <div className="hidden md:flex items-start justify-between gap-3">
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
                className="input-glass px-3 text-[15px] font-bold w-full"
                style={{ minHeight: 44 }}
                spellCheck={true}
                autoComplete="off"
              />
            ) : (
              <button
                type="button"
                disabled={!editable || Boolean(streaming)}
                onClick={() => setEditingTitle(true)}
                className="flex items-start gap-2 w-full min-w-0 text-left group min-h-[44px]"
                title="Renomear documento"
              >
                <span
                  className="text-[15px] font-bold leading-snug break-words"
                  style={{ color: isLight ? '#1E1E1E' : '#fff' }}
                >
                  {titleDraft || 'Petição'}
                </span>
                {editable && !streaming && (
                  <Pencil
                    size={18}
                    className="flex-shrink-0 mt-1 opacity-60 group-hover:opacity-100"
                    style={{ color: '#D4AF37' }}
                    aria-hidden
                  />
                )}
              </button>
            )}
            {statusLabel && (
              <span
                className="text-[13px] inline-flex items-center gap-1 mt-1"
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
                {saveStatus === 'saving' && <Loader2 size={14} className="animate-spin" />}
                {saveStatus === 'saved' && <Check size={14} />}
                {statusLabel}
              </span>
            )}
          </div>

          <div className="flex items-center flex-shrink-0 flex-wrap justify-end" style={{ gap: 8 }}>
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
                  className={btnBarraBase}
                  style={{
                    ...btnBarraStyle,
                    border: isLight ? '1px solid #E5E5E5' : '1px solid rgba(255,255,255,0.12)',
                    color: isLight ? '#666' : '#999',
                    fontWeight: 500,
                  }}
                >
                  {mostrarPrevia ? 'Ocultar prévia' : 'Mostrar prévia'}
                </button>
                <button
                  type="button"
                  onClick={() => setPainelDireitoAberto((v) => !v)}
                  className={btnBarraBase}
                  style={{
                    ...btnBarraStyle,
                    border: isLight ? '1px solid #E5E5E5' : '1px solid rgba(255,255,255,0.12)',
                    color: isLight ? '#666' : '#999',
                    fontWeight: 500,
                  }}
                >
                  <PanelRight size={18} />
                  {painelDireitoAberto ? 'Ocultar painel' : 'Dados / Assistente'}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => void baixarWord()}
              disabled={baixandoUi || Boolean(streaming)}
              className={btnBarraBase}
              style={{ ...btnBarraStyle, background: '#D4AF37', color: '#18213A' }}
            >
              {baixandoUi ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />}
              Baixar em Word (.docx)
            </button>
            {editable && !streaming && (
              <button
                type="button"
                onClick={() => void salvarAgora()}
                disabled={saveStatus === 'saving'}
                className={btnBarraBase}
                style={{
                  ...btnBarraStyle,
                  border: isLight ? '1px solid #E5E5E5' : '1px solid rgba(255,255,255,0.15)',
                  color: isLight ? '#333' : '#eee',
                  fontWeight: 600,
                }}
              >
                {saveStatus === 'saving' ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <Save size={18} />
                )}
                {saveStatus === 'saving' ? 'Salvando…' : 'Salvar'}
              </button>
            )}
            <div className="relative" ref={menuMaisDesktopRef}>
              <button
                type="button"
                onClick={() => setMenuMaisAberto((v) => !v)}
                aria-label="Mais opções"
                aria-expanded={menuMaisAberto}
                className={btnBarraBase}
                style={{
                  minHeight: 44,
                  minWidth: 44,
                  border: isLight ? '1px solid #E5E5E5' : '1px solid rgba(255,255,255,0.15)',
                  color: isLight ? '#333' : '#eee',
                }}
              >
                <MoreHorizontal size={18} />
              </button>
              {menuMaisAberto ? (
                <div
                  role="menu"
                  className="absolute right-0 mt-1 z-30 min-w-[240px] rounded-xl py-1 shadow-lg"
                  style={{
                    background: isLight ? '#fff' : '#1a1a1a',
                    border: isLight ? '1px solid #E5E5E5' : '1px solid rgba(255,255,255,0.12)',
                  }}
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuMaisAberto(false)
                      void copiarTexto()
                    }}
                    className="w-full text-left px-4 py-3 text-[15px] inline-flex items-center gap-2"
                    style={{ color: isLight ? '#111' : '#eee', minHeight: 44 }}
                  >
                    <Copy size={18} /> Copiar texto
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuMaisAberto(false)
                      void baixarPdf()
                    }}
                    className="w-full text-left px-4 py-3 text-[15px] inline-flex items-center gap-2"
                    style={{ color: isLight ? '#111' : '#eee', minHeight: 44 }}
                  >
                    <Download size={18} /> Baixar PDF
                  </button>
                  <label
                    className="w-full px-4 py-3 text-[15px] inline-flex items-center gap-2 cursor-pointer"
                    style={{ color: isLight ? '#111' : '#eee', minHeight: 44 }}
                  >
                    <input
                      type="checkbox"
                      checked={incluirLogo}
                      onChange={(e) => {
                        setIncluirLogo(e.target.checked)
                        downloadRef.current?.setIncluirLogo(e.target.checked)
                      }}
                    />
                    Incluir logo
                  </label>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuMaisAberto(false)
                      setEmailRapidoAberto(true)
                    }}
                    className="w-full text-left px-4 py-3 text-[15px] inline-flex items-center gap-2"
                    style={{ color: isLight ? '#111' : '#eee', minHeight: 44 }}
                  >
                    <Mail size={18} /> Enviar por e-mail
                  </button>
                  {onGerarDeNovo ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuMaisAberto(false)
                        onGerarDeNovo()
                      }}
                      disabled={gerandoDeNovo || Boolean(streaming)}
                      className="w-full text-left px-4 py-3 text-[15px] disabled:opacity-60"
                      style={{ color: isLight ? '#111' : '#eee', minHeight: 44 }}
                    >
                      {gerandoDeNovo ? 'Gerando…' : 'Gerar de novo'}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        </div>

        <p
          className="text-[12px] md:text-[13px] leading-snug"
          style={{ color: isLight ? '#6B7280' : '#888' }}
        >
          {AVISO_RESPONSABILIDADE_IA}
        </p>

        <DownloadButtons
          ref={downloadRef}
          text={previewTextStorage}
          fileName={titleDraft}
          estiloOverride={estilo}
          advOverride={adv}
          pedirConfirmacaoDados
          agentType={agentType}
          previewFirst={false}
          documentId={docIdLocal}
          revisaoStatus={docIdLocal ? revisaoStatus : null}
          somenteApi
          incluirLogo={incluirLogo}
          onIncluirLogoChange={setIncluirLogo}
          onTentarDeNovo={() => {
            if (!docIdLocal) return
            void fetch('/api/revisao-documento', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ documentId: docIdLocal }),
            }).then(() => setRevisaoStatus('em_revisao'))
          }}
        />

        {sheetDownloadAberto ? (
          <div
            className="md:hidden fixed inset-0 z-40 flex items-end"
            style={{ background: 'rgba(0,0,0,0.45)' }}
            onClick={() => setSheetDownloadAberto(false)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setSheetDownloadAberto(false)
            }}
            role="presentation"
          >
            <div
              className="w-full rounded-t-2xl p-4 space-y-2"
              style={{ background: isLight ? '#fff' : '#1a1a1a' }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-label="Baixar documento"
            >
              <button
                type="button"
                onClick={() => {
                  setSheetDownloadAberto(false)
                  void baixarWord()
                }}
                className={btnBarraBase + ' w-full'}
                style={{ ...btnBarraStyle, background: '#D4AF37', color: '#18213A' }}
              >
                Baixar em Word (.docx)
              </button>
              <button
                type="button"
                onClick={() => {
                  setSheetDownloadAberto(false)
                  void baixarPdf()
                }}
                className={btnBarraBase + ' w-full'}
                style={{
                  ...btnBarraStyle,
                  border: isLight ? '1px solid #E5E5E5' : '1px solid rgba(255,255,255,0.15)',
                  color: isLight ? '#333' : '#eee',
                }}
              >
                Baixar PDF
              </button>
              <button
                type="button"
                onClick={() => setSheetDownloadAberto(false)}
                className={btnBarraBase + ' w-full'}
                style={{ ...btnBarraStyle, color: isLight ? '#666' : '#999', fontWeight: 500 }}
              >
                Cancelar
              </button>
            </div>
          </div>
        ) : null}

        {emailRapidoAberto ? (
          <div
            className="rounded-xl p-3 flex flex-wrap gap-2 items-center"
            style={{
              border: isLight ? '1px solid #E5E5E5' : '1px solid rgba(255,255,255,0.12)',
              background: isLight ? '#FAFAFA' : 'rgba(255,255,255,0.03)',
            }}
          >
            <input
              type="email"
              value={emailDestinoBarra}
              onChange={(e) => setEmailDestinoBarra(e.target.value)}
              placeholder="E-mail (vários com vírgula)"
              className="flex-1 min-w-[200px] px-3 text-[15px] rounded-xl"
              style={{
                minHeight: 44,
                background: isLight ? '#fff' : 'rgba(255,255,255,0.04)',
                border: isLight ? '1px solid #E5E5E5' : '1px solid rgba(255,255,255,0.1)',
                color: isLight ? '#111' : '#eee',
              }}
            />
            <button
              type="button"
              onClick={() => void enviarEmailBarra()}
              disabled={enviandoEmailBarra}
              className={btnBarraBase}
              style={{ ...btnBarraStyle, background: '#D4AF37', color: '#18213A' }}
            >
              {enviandoEmailBarra ? 'Enviando…' : 'Enviar'}
            </button>
            <button
              type="button"
              onClick={() => setEmailRapidoAberto(false)}
              className={btnBarraBase}
              style={{
                ...btnBarraStyle,
                border: isLight ? '1px solid #E5E5E5' : '1px solid rgba(255,255,255,0.12)',
                color: isLight ? '#666' : '#999',
                fontWeight: 500,
              }}
            >
              Cancelar
            </button>
          </div>
        ) : null}
      </div>

      <div className="mb-2 flex items-center" style={{ gap: 8 }}>
        <div
          className="inline-flex rounded-xl overflow-hidden text-[15px] font-bold"
          role="group"
          aria-label="Modo de visualização"
          style={{ border: '1px solid rgba(212,175,55,0.35)' }}
        >
          <button
            type="button"
            onClick={() => setModoVisao('documento')}
            className="px-4 transition-colors"
            style={{
              minHeight: 44,
              background: modoVisao === 'documento' ? '#D4AF37' : 'transparent',
              color: modoVisao === 'documento' ? '#18213A' : '#D4AF37',
            }}
          >
            Documento
          </button>
          <button
            type="button"
            onClick={() => setModoVisao('pdf')}
            className="px-4 transition-colors"
            style={{
              minHeight: 44,
              background: modoVisao === 'pdf' ? '#D4AF37' : 'transparent',
              color: modoVisao === 'pdf' ? '#18213A' : '#D4AF37',
            }}
          >
            PDF
          </button>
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
                      className="relative px-3 text-[15px] font-medium whitespace-nowrap transition-colors"
                      style={{
                        minHeight: 44,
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
                {usarEditorHtml ? (
                  <SdDocumentoRichEditor
                    key={`html-editor-${htmlSeedKey}`}
                    htmlInicial={htmlFonteUnica}
                    onSave={salvarHtmlPeticao}
                    mostrarEstrutura={mostrarEstruturaHtml}
                    onMostrarEstruturaChange={setMostrarEstruturaHtml}
                    isLight={isLight}
                    label="Petição"
                    className="h-full"
                  />
                ) : (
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
                      const res = await apiFetch('/api/peticao-ajustar-trecho', {
                        longRunning: true,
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
                )}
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

            {leftTab === 'folha' && mostrarAbaFolha && (
              <div
                className={`p-4 space-y-4 overflow-auto ${
                  fillHeight ? 'flex-1 min-h-0' : 'max-h-[70vh]'
                }`}
              >
                {temFolhaSalva ? (
                  <>
                    {htmlFolhaSalva ? (
                      <div
                        className="rounded-xl border p-4 text-sm leading-relaxed"
                        style={{
                          borderColor: isLight
                            ? '#E8E8E8'
                            : 'rgba(255,255,255,0.1)',
                          background: isLight ? '#fff' : 'rgba(0,0,0,0.2)',
                        }}
                        dangerouslySetInnerHTML={{ __html: htmlFolhaSalva }}
                      />
                    ) : (
                      <p className="text-[14px]" style={{ color: '#888' }}>
                        Folha de rosto salva (arquivo .docx). Use os downloads
                        na barra superior.
                      </p>
                    )}
                    <p className="text-[13px]" style={{ color: '#888' }}>
                      A folha de rosto salva entra nos downloads da barra
                      superior (Word/PDF conforme a posição configurada).
                    </p>
                  </>
                ) : (
                  <div className="space-y-3">
                    <p className="text-[14px]" style={{ color: '#888' }}>
                      {MSG_SEM_FOLHA}
                    </p>
                    <button
                      type="button"
                      disabled={gerandoFolha || streaming}
                      onClick={() => void gerarFolhaRostoAgora()}
                      className="inline-flex items-center gap-2 rounded-xl px-4 font-bold text-[14px] disabled:opacity-60"
                      style={{
                        minHeight: 44,
                        background: '#D4AF37',
                        color: '#1a1a1a',
                      }}
                    >
                      {gerandoFolha ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : null}
                      Gerar folha de rosto agora
                    </button>
                    {!docIdLocal ? (
                      <p className="text-[12px]" style={{ color: '#888' }}>
                        Salve o documento para persistir a folha no banco.
                      </p>
                    ) : null}
                  </div>
                )}
              </div>
            )}

            {leftTab === 'dados' && ehSm && (
              <div className={fillHeight ? 'flex-1 min-h-0 overflow-auto' : undefined}>
              <PeticaoDadosCaso
                text={draft}
                onTextChange={handleEdit}
                formData={dadosLocais}
                formSnapshot={formSnapshot}
                onFormDataChange={(data) => {
                  handleFormDataChange(data)
                  // Propaga campos de dados (não chaves internas _*) no HTML
                  const mudancas: Record<string, string> = {}
                  for (const [k, v] of Object.entries(data)) {
                    if (k.startsWith('_')) continue
                    if (String(dadosLocais[k] || '') !== String(v || '')) {
                      mudancas[k] = String(v || '')
                    }
                  }
                  if (Object.keys(mudancas).length > 0 && htmlEditado.trim()) {
                    aplicarDadosNoTexto(mudancas)
                  }
                }}
                clientId={clientId}
                isLight={isLight}
                onDirtyChange={setDadosDirty}
              />
              </div>
            )}

            {leftTab === 'anexos' && (
              <div className={fillHeight ? 'flex-1 min-h-0 overflow-auto' : undefined}>
                <PeticaoAnexos
                  documentId={docIdLocal}
                  clientId={clientId}
                  officeId={officeId}
                  formData={dadosLocais}
                  agentType={agentType}
                  isLight={isLight}
                  onFormDataChange={(data) => {
                    handleFormDataChange(data)
                  }}
                  onAplicarCamposNoTexto={(updates) => {
                    aplicarDadosNoTexto(updates)
                  }}
                  onAtualizarProvas={(provas) => {
                    const base = htmlEditado.trim() || htmlFonteUnica
                    const next = atualizarProvasNoHtml(base, provas)
                    setHtmlEditado(next)
                    void salvarHtmlPeticao(next)
                  }}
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
                text={htmlEditado.trim() || previewTextStorage}
                onTextChange={(novo) => {
                  if (htmlEditado.trim() || (novo.includes('<') && novo.includes('>'))) {
                    setHtmlEditado(novo)
                    void salvarHtmlPeticao(novo)
                    return
                  }
                  handleEdit(novo)
                }}
                documentId={docIdLocal}
                agentType={agentType}
                dadosCaso={dadosLocais}
                isLight={isLight}
                lawyerId={lawyerId}
                officeId={officeId}
                autoStart={autoAvaliar}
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
                  onVer={(html) => {
                    storageRef.current = html
                    setDraft(toEditorView(html))
                    onChange?.(html)
                    setModoVisao('documento')
                    if (!previewFixa) setLeftTab('previa')
                    else setLeftTab('texto')
                  }}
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
                <p className="mt-3 text-[13px]" style={{ color: isLight ? '#888' : '#777' }}>
                  <a
                    href={docIdLocal ? `/editor?id=${docIdLocal}` : '/editor'}
                    className="underline font-medium"
                    style={{ color: '#D4AF37' }}
                  >
                    Abrir no editor completo
                  </a>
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
                        className="relative px-3 text-[15px] font-medium whitespace-nowrap"
                        style={{
                          minHeight: 44,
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
                htmlOverride={htmlEditado.trim() ? htmlEditado : null}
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
          <BannerCamposCompletar texto={previewTextStorage} className="mt-2 mb-2" />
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
          documentId={docIdLocal}
          streaming={streaming}
          isLight={isLight}
        />
      )}
    </div>
  )
}
