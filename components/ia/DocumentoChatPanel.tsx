'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  ArrowLeft,
  ExternalLink,
  Loader2,
  MessageSquare,
  Save,
  X,
} from 'lucide-react'
import { createBrowserClient } from '@supabase/ssr'
import { DownloadButtons } from '@/components/DownloadButtons'
import { PeticaoRichEditor } from '@/components/peticao/PeticaoRichEditor'
import { EdicaoAoVivoChat } from '@/components/ia/EdicaoAoVivoChat'
import { PontosAtencaoRevisao } from '@/components/peticao/PontosAtencaoRevisao'
import { CitacaoNaoVerificada } from '@/components/CitacaoNaoVerificada'
import { EditorCabecalho } from '@/components/editor/EditorCabecalho'
import {
  useDocumentoChat,
  type DocumentoChatAberto,
} from '@/components/ia/DocumentoChatContext'
import { limparMetaDocumento, rotuloTipoDocumentoChat } from '@/lib/documento-chat'
import {
  normalizarRevisaoStatus,
  type RevisaoStatus,
} from '@/lib/documento-revisao'
import { useLawyerProfile } from '@/components/perfil/LawyerProfileProvider'
import { useOfficeScopeOptional } from '@/components/providers/OfficeProvider'
import type { Database } from '@/lib/supabase/database.types'

type Aba = 'documento' | 'alteracoes' | 'revisao'

type Props = {
  isLight?: boolean
  /** Desktop: coluna; mobile: overlay fullscreen. */
  variant?: 'aside' | 'overlay'
  className?: string
}

/**
 * Painel lateral (canvas) do documento no chat IA.
 * Chat permanece à esquerda; aqui o advogado lê, edita e pede alterações.
 */
export function DocumentoChatPanel({
  isLight = false,
  variant = 'aside',
  className = '',
}: Props) {
  const { aberto, fechar, atualizarAberto } = useDocumentoChat()
  if (!aberto) return null
  return (
    <DocumentoChatPanelInner
      doc={aberto}
      isLight={isLight}
      variant={variant}
      className={className}
      onFechar={fechar}
      onAtualizar={atualizarAberto}
    />
  )
}

function DocumentoChatPanelInner({
  doc,
  isLight,
  variant,
  className,
  onFechar,
  onAtualizar,
}: {
  doc: DocumentoChatAberto
  isLight: boolean
  variant: 'aside' | 'overlay'
  className: string
  onFechar: () => void
  onAtualizar: (patch: Partial<DocumentoChatAberto>) => void
}) {
  const { lawyer } = useLawyerProfile()
  const officeScope = useOfficeScopeOptional()
  const currentOffice = officeScope?.currentOffice
  const [titulo, setTitulo] = useState(doc.title || 'Documento')
  const [texto, setTexto] = useState(limparMetaDocumento(doc.text || ''))
  const [agentType, setAgentType] = useState(doc.agentType || null)
  const [clientName, setClientName] = useState(doc.clientName || '')
  const [revisaoStatus, setRevisaoStatus] = useState<RevisaoStatus | null>(
    doc.revisaoStatus ?? null,
  )
  const [loading, setLoading] = useState(!doc.text)
  const [saving, setSaving] = useState(false)
  const [saveMsg, setSaveMsg] = useState<string | null>(null)
  const [aba, setAba] = useState<Aba>(doc.abaInicial || 'documento')
  const [erro, setErro] = useState<string | null>(null)
  const [instrucaoEdicao, setInstrucaoEdicao] = useState(
    doc.instrucaoEdicao || null,
  )
  const highlightRef = useRef<HTMLDivElement>(null)
  const isLocalId = doc.documentId.startsWith('local-')

  const logoUrl =
    currentOffice?.logo_url || lawyer?.logo_url || null

  const carregar = useCallback(async () => {
    if (isLocalId) {
      setLoading(false)
      return
    }
    setLoading(true)
    setErro(null)
    try {
      const supabase = createBrowserClient<Database>(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      )
      const { data, error } = await supabase
        .from('documents')
        .select('title, content, agent_type, revisao_status, client_name')
        .eq('id', doc.documentId)
        .maybeSingle()
      if (error || !data) {
        if (!doc.text) setErro('Não foi possível abrir o documento.')
        return
      }
      const content = limparMetaDocumento(String(data.content || ''))
      setTexto(content)
      setTitulo(String(data.title || doc.title || 'Documento'))
      setAgentType((data.agent_type as string) || doc.agentType || null)
      setRevisaoStatus(normalizarRevisaoStatus(data.revisao_status))
      const nome = data.client_name || doc.clientName
      if (nome) setClientName(String(nome))
      onAtualizar({
        text: content,
        title: String(data.title || doc.title || 'Documento'),
        agentType: (data.agent_type as string) || doc.agentType,
        clientName: nome ? String(nome) : doc.clientName,
        revisaoStatus: normalizarRevisaoStatus(data.revisao_status),
      })
    } catch {
      if (!doc.text) setErro('Falha ao carregar o documento.')
    } finally {
      setLoading(false)
    }
  }, [doc.documentId, doc.text, doc.title, doc.agentType, doc.clientName, isLocalId, onAtualizar])

  useEffect(() => {
    if (doc.text) {
      setTexto(limparMetaDocumento(doc.text))
      setLoading(false)
    }
    setTitulo(doc.title || 'Documento')
    if (doc.agentType) setAgentType(doc.agentType)
    if (doc.clientName) setClientName(doc.clientName)
    if (doc.revisaoStatus) setRevisaoStatus(doc.revisaoStatus)
    if (doc.instrucaoEdicao) {
      setInstrucaoEdicao(doc.instrucaoEdicao)
      setAba('alteracoes')
    }
    if (doc.abaInicial) setAba(doc.abaInicial)
  }, [
    doc.documentId,
    doc.text,
    doc.title,
    doc.agentType,
    doc.clientName,
    doc.revisaoStatus,
    doc.instrucaoEdicao,
    doc.abaInicial,
  ])

  useEffect(() => {
    if (!doc.text) void carregar()
  }, [doc.documentId]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!doc.highlightTrecho || !texto) return
    const t = window.setTimeout(() => {
      highlightRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 200)
    return () => window.clearTimeout(t)
  }, [doc.highlightTrecho, texto])

  async function salvar() {
    if (isLocalId) {
      setSaveMsg('Documento ainda sem ID — salve pela página Documentos.')
      return
    }
    setSaving(true)
    setSaveMsg(null)
    try {
      const supabase = createBrowserClient<Database>(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      )
      const { error } = await supabase
        .from('documents')
        .update({ title: titulo, content: texto })
        .eq('id', doc.documentId)
      if (error) setSaveMsg(error.message)
      else {
        setSaveMsg('Salvo.')
        onAtualizar({ title: titulo, text: texto })
      }
    } catch {
      setSaveMsg('Falha ao salvar.')
    } finally {
      setSaving(false)
    }
  }

  const tipoLabel = rotuloTipoDocumentoChat(agentType)
  const fileName = (titulo || 'documento').replace(/\s+/g, '-').toLowerCase().slice(0, 60)

  const highlightBlock = useMemo(() => {
    const trecho = doc.highlightTrecho?.trim()
    if (!trecho || !texto.includes(trecho)) return null
    return trecho
  }, [doc.highlightTrecho, texto])

  const shellClass =
    variant === 'overlay'
      ? 'fixed inset-0 z-[60] flex flex-col'
      : `flex flex-col h-full min-h-0 flex-shrink-0 w-full lg:w-[min(52vw,640px)] ${className}`

  const bg = isLight ? '#F8F8F8' : '#0A0A0A'
  const border = isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.1)'

  return (
    <aside
      className={shellClass}
      style={{
        background: bg,
        borderLeft: variant === 'aside' ? `1px solid ${border}` : undefined,
      }}
      aria-label="Painel do documento"
    >
      <header
        className="flex items-center gap-2 px-3 py-2.5 flex-shrink-0"
        style={{ borderBottom: `1px solid ${border}` }}
      >
        <button
          type="button"
          onClick={onFechar}
          className="w-9 h-9 rounded-xl flex items-center justify-center"
          style={{
            background: isLight ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)',
            color: isLight ? '#18213A' : '#F5F0E6',
          }}
          aria-label={variant === 'overlay' ? 'Voltar ao chat' : 'Fechar painel'}
        >
          {variant === 'overlay' ? <ArrowLeft size={16} /> : <X size={16} />}
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold tracking-widest" style={{ color: '#D4AF37' }}>
            DOCUMENTO
          </p>
          <p
            className="text-sm font-semibold truncate"
            style={{ color: isLight ? '#1E1E1E' : '#F5F0E6' }}
          >
            {titulo}
          </p>
          <p className="text-[11px] truncate" style={{ color: '#888' }}>
            {[tipoLabel, clientName || null].filter(Boolean).join(' · ')}
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => void salvar()}
          className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold disabled:opacity-50"
          style={{
            background: 'rgba(212,175,55,0.14)',
            color: '#D4AF37',
            border: '1px solid rgba(212,175,55,0.35)',
          }}
        >
          {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
          Salvar
        </button>
      </header>

      <div
        className="flex flex-wrap items-center gap-2 px-3 py-2 flex-shrink-0"
        style={{ borderBottom: `1px solid ${border}` }}
      >
        {!isLocalId ? (
          <Link
            href={`/documentos?id=${doc.documentId}`}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold"
            style={{
              border: '1px solid rgba(212,175,55,0.35)',
              color: '#D4AF37',
              background: 'rgba(212,175,55,0.08)',
            }}
          >
            <ExternalLink size={11} /> Abrir no editor completo
          </Link>
        ) : null}
        {texto ? (
          <DownloadButtons
            text={texto}
            fileName={fileName}
            agentType={agentType}
            documentId={isLocalId ? null : doc.documentId}
            revisaoStatus={revisaoStatus}
            onTentarDeNovo={() => {
              if (isLocalId) return
              void fetch('/api/revisao-documento', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ documentId: doc.documentId }),
              }).then(() => {
                setRevisaoStatus('em_revisao')
                void carregar()
              })
            }}
            pedirConfirmacaoDados={false}
            previewFirst={false}
            labelPdf="Baixar PDF"
            labelDocx="Baixar .docx"
          />
        ) : null}
        {saveMsg ? (
          <span className="text-[10px]" style={{ color: '#888' }}>
            {saveMsg}
          </span>
        ) : null}
      </div>

      <div
        className="flex gap-1 px-3 py-2 flex-shrink-0"
        style={{ borderBottom: `1px solid ${border}` }}
      >
        {(
          [
            ['documento', 'Documento'],
            ['alteracoes', 'Pedir alterações'],
            ['revisao', 'Revisão'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setAba(id)}
            className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold"
            style={{
              background:
                aba === id ? 'rgba(212,175,55,0.18)' : 'transparent',
              color: aba === id ? '#D4AF37' : isLight ? '#555' : '#999',
            }}
          >
            {id === 'alteracoes' ? (
              <span className="inline-flex items-center gap-1">
                <MessageSquare size={11} /> {label}
              </span>
            ) : (
              label
            )}
          </button>
        ))}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
        {loading ? (
          <p className="text-xs flex items-center gap-1.5" style={{ color: '#888' }}>
            <Loader2 size={14} className="animate-spin" /> Abrindo documento…
          </p>
        ) : null}
        {erro ? (
          <p className="text-xs" style={{ color: '#ef4444' }}>
            {erro}
          </p>
        ) : null}

        {aba === 'documento' && !loading ? (
          <div
            className="rounded-xl overflow-hidden"
            style={{
              background: isLight ? '#fff' : '#12141a',
              border: `1px solid ${border}`,
            }}
          >
            <div className="p-4 border-b" style={{ borderColor: border }}>
              <EditorCabecalho
                titulo={titulo}
                logoUrl={logoUrl}
                onTituloChange={setTitulo}
              />
            </div>
            {highlightBlock ? (
              <div
                ref={highlightRef}
                className="mx-4 mt-3 px-3 py-2 rounded-lg text-[12px] leading-relaxed"
                style={{
                  background: 'rgba(212,175,55,0.12)',
                  border: '1px solid rgba(212,175,55,0.35)',
                  color: isLight ? '#1E1E1E' : '#F5F0E6',
                }}
              >
                <p className="text-[10px] font-bold tracking-widest mb-1" style={{ color: '#D4AF37' }}>
                  TRECHO CITADO NO CHAT
                </p>
                <p className="whitespace-pre-wrap">{highlightBlock}</p>
              </div>
            ) : null}
            <div className="p-2">
              <PeticaoRichEditor
                value={texto}
                onChange={(v) => {
                  setTexto(v)
                  onAtualizar({ text: v })
                }}
                isLight={isLight}
                minHeight={variant === 'overlay' ? 360 : 420}
                aria-label="Conteúdo do documento no painel"
              />
            </div>
            <div className="px-2 pb-3">
              <CitacaoNaoVerificada
                text={texto}
                documentId={isLocalId ? null : doc.documentId}
                isLight={isLight}
                onTextChange={(v) => {
                  setTexto(v)
                  onAtualizar({ text: v })
                }}
              />
            </div>
          </div>
        ) : null}

        {aba === 'alteracoes' && !loading ? (
          <EdicaoAoVivoChat
            documentId={isLocalId ? null : doc.documentId}
            textoInicial={texto}
            instrucaoInicial={instrucaoEdicao}
            isLight={isLight}
            docxBase64={doc.docxBase64}
            modeloArquivoPath={doc.modeloArquivoPath}
            onTextoFinalChange={(v) => {
              setTexto(v)
              onAtualizar({ text: v })
            }}
            onSalvo={(v) => {
              setTexto(v)
              onAtualizar({ text: v, instrucaoEdicao: null })
              setInstrucaoEdicao(null)
              setSaveMsg('Alterações do chat salvas.')
            }}
          />
        ) : null}

        {aba === 'revisao' && !loading ? (
          isLocalId ? (
            <p className="text-xs" style={{ color: '#888' }}>
              Salve o documento para acompanhar a revisão automática.
            </p>
          ) : (
            <PontosAtencaoRevisao
              documentId={doc.documentId}
              revisaoStatus={revisaoStatus}
              isLight={isLight}
              onStatusChange={(st) => {
                setRevisaoStatus(st)
                onAtualizar({ revisaoStatus: st })
              }}
            />
          )
        ) : null}
      </div>
    </aside>
  )
}
