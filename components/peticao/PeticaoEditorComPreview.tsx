'use client'

import { useEffect, useRef, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { Check, Loader2, Pencil } from 'lucide-react'
import { DownloadButtons } from '@/components/DownloadButtons'
import { AvisoCitacao } from '@/components/AvisoCitacao'
import { CitacaoNaoVerificada } from '@/components/CitacaoNaoVerificada'
import { PeticaoPreview } from '@/components/peticao/PeticaoPreview'
import { PeticaoRichEditor } from '@/components/peticao/PeticaoRichEditor'
import { PeticaoDadosCaso } from '@/components/peticao/PeticaoDadosCaso'
import { PeticaoAssistente } from '@/components/peticao/PeticaoAssistente'
import { PeticaoAvaliacao } from '@/components/peticao/PeticaoAvaliacao'
import { PontosAtencaoRevisao } from '@/components/peticao/PontosAtencaoRevisao'
import { SalvarAcessoPeticao } from '@/components/peticao/SalvarAcessoPeticao'
import { VersoesPanel } from '@/components/editor/VersoesPanel'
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
}: Props) {
  const [revisaoStatus, setRevisaoStatus] = useState<RevisaoStatus | null>(
    revisaoStatusProp,
  )
  useEffect(() => {
    if (revisaoStatusProp) setRevisaoStatus(revisaoStatusProp)
  }, [revisaoStatusProp])
  const [advLoaded, setAdvLoaded] = useState<DadosAdvogadoPeticao>({})
  const [leftTab, setLeftTab] = useState<LeftTab>('texto')
  const [draft, setDraft] = useState(text)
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
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const titleInputRef = useRef<HTMLInputElement>(null)
  const hydratedRef = useRef(false)
  const lastVersaoContent = useRef<string>('')

  const previewFixaMedia = usePreviewFixa()
  const previewFixa = layoutMode === 'tabs' ? false : previewFixaMedia

  const draftKey = chaveRascunhoPeticao({
    documentId,
    clientId,
    agentType,
    fileName,
  })

  useEffect(() => {
    setDraft(text)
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
  const previewText = draft
  const ehSm =
    agentType === 'salario-maternidade-rural' ||
    draft.includes('<<<SM_RURAL_V2>>>') ||
    Boolean(formData || formSnapshot)

  async function persist(
    nextTitle: string,
    nextContent: string,
    opts?: { gravarVersao?: boolean },
  ) {
    if (streaming) return
    gravarRascunhoPeticao(draftKey, { title: nextTitle, content: nextContent })

    if (!documentId) {
      setSaveStatus('saving')
      onFileNameChange?.(nextTitle)
      onChange?.(nextContent)
      onSaved?.({ title: nextTitle.trim() || 'Petição', content: nextContent })
      const agora = new Date()
      setSalvoEm(agora)
      setSaveStatus('saved')
      window.setTimeout(() => setSaveStatus((s) => (s === 'saved' ? 'idle' : s)), 4000)
      return
    }

    setSaveStatus('saving')
    const { error } = await supabase
      .from('documents')
      .update({
        title: nextTitle.trim() || 'Petição',
        content: nextContent,
      })
      .eq('id', documentId)

    if (error) {
      setSaveStatus('error')
      return
    }
    const agora = new Date()
    setSalvoEm(agora)
    setSaveStatus('saved')
    onSaved?.({ title: nextTitle.trim() || 'Petição', content: nextContent })
    window.setTimeout(() => setSaveStatus((s) => (s === 'saved' ? 'idle' : s)), 4000)

    // Snapshot só em salvar explícito / restauração (não no autosave)
    if (
      opts?.gravarVersao &&
      lawyerId &&
      nextContent.trim() &&
      nextContent !== lastVersaoContent.current
    ) {
      lastVersaoContent.current = nextContent
      void criarVersao({
        document_id: documentId,
        lawyer_id: lawyerId,
        office_id: officeId,
        conteudo: nextContent,
        origem: 'manual',
        rotulo: `Salvo ${agora.toLocaleString('pt-BR')}`,
      }).then(() => setRefreshVersoes((n) => n + 1))
    }
  }

  function scheduleSave(nextTitle: string, nextContent: string) {
    if (streaming) return
    setSaveStatus('dirty')
    gravarRascunhoPeticao(draftKey, { title: nextTitle, content: nextContent })
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      void persist(nextTitle, nextContent)
    }, AUTOSAVE_MS)
  }

  function handleEdit(v: string) {
    setDraft(v)
    onChange?.(v)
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
    await persist(titleDraft, draft, { gravarVersao: true })
  }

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

  const textoDirty = saveStatus === 'dirty' || saveStatus === 'saving'
  const tabs: Array<{ id: LeftTab; label: string; dirty?: boolean; hide?: boolean }> = [
    { id: 'texto', label: 'Texto', dirty: textoDirty },
    { id: 'dados', label: 'Dados do caso', dirty: dadosDirty, hide: !ehSm },
    { id: 'assistente', label: 'Assistente' },
    { id: 'avaliar', label: 'Avaliar' },
    { id: 'versoes', label: 'Versões', hide: !documentId },
    { id: 'previa', label: 'Prévia', hide: previewFixa },
  ]

  const showEditorPane = leftTab !== 'previa'
  const showPreviewPane = previewFixa || leftTab === 'previa'

  return (
    <div className="mt-4">
      <div className="mb-3 space-y-2">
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
          {editable && !streaming && (
            <button
              type="button"
              onClick={() => void salvarAgora()}
              disabled={saveStatus === 'saving'}
              className="px-3 py-1.5 rounded-lg text-xs font-bold transition-all hover:opacity-90"
              style={{
                background: 'rgba(212,175,55,0.15)',
                border: '1px solid rgba(212,175,55,0.35)',
                color: '#D4AF37',
              }}
            >
              Salvar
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
          {agentType === AGENT_SEGURO_DEFESO ? (
            <span
              className="text-[11px] px-2 opacity-70"
              title="Use Confirmar geração definitiva no painel acima"
            >
              Downloads via conferência SD
            </span>
          ) : (
            <DownloadButtons
              text={draft}
              fileName={titleDraft}
              estiloOverride={estilo}
              advOverride={adv}
              pedirConfirmacaoDados
              agentType={agentType}
              previewFirst
              documentId={documentId}
              revisaoStatus={documentId ? revisaoStatus : null}
              onTentarDeNovo={() => {
                if (!documentId) return
                void fetch('/api/revisao-documento', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ documentId }),
                }).then(() => setRevisaoStatus('em_revisao'))
              }}
            />
          )}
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

      <div
        className={`grid gap-3 ${
          previewFixa && showPreviewPane ? 'grid-cols-2' : 'grid-cols-1'
        }`}
      >
        {showEditorPane && (
          <div
            className="rounded-xl overflow-hidden flex flex-col"
            style={{
              background: isLight ? '#fff' : '#050300',
              border: '1px solid rgba(212,175,55,0.15)',
              minHeight: 320,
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
                <PeticaoRichEditor
                  value={draft}
                  onChange={handleEdit}
                  readOnly={Boolean(streaming)}
                  streaming={Boolean(streaming)}
                  isLight={isLight}
                  minHeight={420}
                  ajustandoIndice={ajustandoIndice}
                  onAjustarTrecho={async ({ trecho, anterior, seguinte, instrucao, indice }) => {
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
                      const data = await res.json()
                      if (!res.ok) throw new Error(data.error || 'Falha ao ajustar')
                      return String(data.trecho || data.texto || trecho)
                    } catch (e) {
                      console.error(e)
                      return null
                    } finally {
                      setAjustandoIndice(null)
                    }
                  }}
                />
              ) : (
                <div
                  className="p-4 font-mono text-xs leading-relaxed overflow-auto max-h-[70vh] whitespace-pre-wrap"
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
            )}

            {leftTab === 'assistente' && (
              <PeticaoAssistente
                text={draft}
                onTextChange={handleEdit}
                dadosCaso={dadosLocais}
                isLight={isLight}
              />
            )}

            {leftTab === 'avaliar' && (
              <PeticaoAvaliacao
                text={draft}
                onTextChange={handleEdit}
                documentId={documentId}
                agentType={agentType}
                dadosCaso={dadosLocais}
                isLight={isLight}
              />
            )}

            {leftTab === 'versoes' && (
              <div className="p-3 overflow-auto max-h-[70vh]">
                <VersoesPanel
                  documentId={documentId}
                  lawyerId={lawyerId}
                  officeId={officeId}
                  htmlAtual={draft}
                  refreshKey={refreshVersoes}
                  onRestaurar={(html) => {
                    setDraft(html)
                    onChange?.(html)
                    lastVersaoContent.current = ''
                    void persist(titleDraft, html, { gravarVersao: true })
                    setLeftTab('texto')
                  }}
                />
                <p className="mt-2 text-[11px]" style={{ color: isLight ? '#888' : '#777' }}>
                  Cada salvamento cria um snapshot. Restaurar aplica o conteúdo e gera
                  uma nova versão (o histórico não é apagado). Editor Word completo:{' '}
                  <a
                    href={documentId ? `/editor?id=${documentId}` : '/editor'}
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
              <div className="px-4 pb-2 text-[10px]" style={{ color: '#D4AF37' }}>
                Gerando… a edição fica liberada ao concluir.
              </div>
            )}
          </div>
        )}

        {showPreviewPane && (
          <div
            className="rounded-xl overflow-hidden flex flex-col"
            style={{
              background: isLight ? '#E8E8E8' : '#1a1a16',
              border: '1px solid rgba(212,175,55,0.15)',
              minHeight: 320,
              maxHeight: '70vh',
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
                <span
                  className="font-medium tracking-normal normal-case"
                  style={{ color: '#D4AF37' }}
                  aria-live="polite"
                >
                  Gerando…
                </span>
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
                text={previewText}
                adv={adv}
                estilo={estilo}
                corPeticao={corPeticao || adv.cor_peticao || undefined}
                agentType={agentType}
                streaming={Boolean(streaming)}
                debounceMs={150}
                streamingDebounceMs={80}
                className="h-full max-h-[calc(70vh-48px)]"
              />
            </div>
          </div>
        )}
      </div>

      {!streaming && leftTab === 'texto' && (
        <>
          <PontosAtencaoRevisao
            documentId={documentId}
            revisaoStatus={revisaoStatus}
            isLight={isLight}
            onStatusChange={(s) => setRevisaoStatus(s)}
          />
          <CitacaoNaoVerificada
            text={draft}
            documentId={documentId}
            isLight={isLight}
            className="mt-2"
            onTextChange={handleEdit}
          />
          <AvisoCitacao text={draft} isLight={isLight} className="mt-2" />
        </>
      )}

      {!streaming && draft.trim().length > 40 && (
        <SalvarAcessoPeticao
          text={draft}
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
