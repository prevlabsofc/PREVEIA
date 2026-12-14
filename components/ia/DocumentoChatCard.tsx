'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  ExternalLink,
  Eye,
  FileText,
  Loader2,
} from 'lucide-react'
import { createBrowserClient } from '@supabase/ssr'
import { DownloadButtons } from '@/components/DownloadButtons'
import { PeticaoChatCard } from '@/components/ia/peticao/PeticaoChatCard'
import {
  StatusAnimado,
  ETAPAS_GERAR_PETICAO,
} from '@/components/ui/StatusAnimado'
import { useDocumentoChat } from '@/components/ia/DocumentoChatContext'
import {
  labelRevisaoStatusChat,
  limparMetaDocumento,
  previasLinhasDocumento,
  resumoPontosAtencao,
  rotuloTipoDocumentoChat,
} from '@/lib/documento-chat'
import {
  extrairPontosAtencao,
  normalizarRevisaoStatus,
  revisaoEmAndamento,
  type PontoAtencaoRevisao,
  type RevisaoStatus,
} from '@/lib/documento-revisao'
import type { Database } from '@/lib/supabase/database.types'

export type DocumentoChatCardProps = {
  documentId?: string | null
  title?: string
  text?: string | null
  agentType?: string | null
  clientName?: string | null
  clientId?: string | null
  fileName?: string
  isLight?: boolean
  revisaoStatus?: RevisaoStatus | null
  streaming?: boolean
  error?: string | null
  /** Quando ainda não há documentId (stream), mostra cartão provisório. */
  provisional?: boolean
  onAvaliar?: () => void
}

/**
 * Cartão de documento no chat: metadados + prévia curta + Ver documento.
 * Nunca despeja o texto inteiro na conversa.
 */
export function DocumentoChatCard({
  documentId = null,
  title = 'Documento gerado',
  text: textProp = null,
  agentType = null,
  clientName: clientNameProp = null,
  clientId = null,
  fileName,
  isLight = false,
  revisaoStatus: statusProp = null,
  streaming = false,
  error = null,
  provisional = false,
  onAvaliar,
}: DocumentoChatCardProps) {
  const { abrir } = useDocumentoChat()
  const [text, setText] = useState(() => limparMetaDocumento(textProp || ''))
  const [titleState, setTitleState] = useState(title)
  const [clientName, setClientName] = useState(clientNameProp || '')
  const [agent, setAgent] = useState(agentType)
  const [revisaoStatus, setRevisaoStatus] = useState<RevisaoStatus | null>(
    statusProp ?? (textProp ? 'em_revisao' : null),
  )
  const [pontos, setPontos] = useState<PontoAtencaoRevisao[]>([])
  const [loading, setLoading] = useState(Boolean(documentId) && !textProp)
  const [erroLoad, setErroLoad] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    if (!documentId) {
      setLoading(false)
      return
    }
    setLoading(true)
    setErroLoad(null)
    try {
      const supabase = createBrowserClient<Database>(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      )
      const { data, error: qErr } = await supabase
        .from('documents')
        .select(
          'title, content, agent_type, revisao_status, revisao_pontos, form_data, client_id, client_name',
        )
        .eq('id', documentId)
        .maybeSingle()

      if (qErr) {
        if (/revisao_status|revisao_pontos|client_name/i.test(qErr.message)) {
          const fb = await supabase
            .from('documents')
            .select('title, content, agent_type, client_id, client_name')
            .eq('id', documentId)
            .maybeSingle()
          if (fb.error || !fb.data) {
            setErroLoad('Não foi possível carregar o documento.')
            return
          }
          if (!textProp) setText(limparMetaDocumento(String(fb.data.content || '')))
          setTitleState(String(fb.data.title || title))
          setAgent((fb.data.agent_type as string) || agentType)
          if (fb.data.client_name || clientNameProp) {
            setClientName(String(fb.data.client_name || clientNameProp))
          }
          setRevisaoStatus('revisado')
          return
        }
        setErroLoad('Não foi possível carregar o documento.')
        return
      }
      if (!data) {
        setErroLoad('Documento não encontrado.')
        return
      }
      if (!textProp) setText(limparMetaDocumento(String(data.content || '')))
      setTitleState(String(data.title || title))
      setAgent((data.agent_type as string) || agentType)
      setRevisaoStatus(normalizarRevisaoStatus(data.revisao_status) || 'revisado')
      setPontos(
        extrairPontosAtencao({
          revisaoPontos: data.revisao_pontos,
          formData: data.form_data,
        }),
      )
      const nomeCliente = data.client_name || clientNameProp
      if (nomeCliente) setClientName(String(nomeCliente))
    } catch {
      setErroLoad('Falha ao carregar o documento.')
    } finally {
      setLoading(false)
    }
  }, [documentId, textProp, title, agentType, clientNameProp])

  useEffect(() => {
    if (statusProp) setRevisaoStatus(statusProp)
  }, [statusProp])

  useEffect(() => {
    if (clientNameProp) setClientName(clientNameProp)
  }, [clientNameProp])

  useEffect(() => {
    if (textProp) {
      setText(limparMetaDocumento(textProp))
      setLoading(false)
      if (!statusProp && documentId) setRevisaoStatus('em_revisao')
      return
    }
    void carregar()
  }, [textProp, statusProp, documentId, carregar])

  useEffect(() => {
    if (!documentId || !revisaoEmAndamento(revisaoStatus)) return
    const id = window.setInterval(() => {
      void carregar()
    }, 2500)
    return () => window.clearInterval(id)
  }, [documentId, revisaoStatus, carregar])

  const linhas = useMemo(() => previasLinhasDocumento(text), [text])
  const tipoLabel = rotuloTipoDocumentoChat(agent, 'Documento')
  const rev = labelRevisaoStatusChat(revisaoStatus)
  const pontosResumo = resumoPontosAtencao(pontos, 3)
  const nomeArquivo =
    fileName ||
    (titleState || 'documento').replace(/\s+/g, '-').toLowerCase().slice(0, 60)

  const corStatus =
    rev.tom === 'ok'
      ? '#22C55E'
      : rev.tom === 'andamento'
        ? '#D4AF37'
        : rev.tom === 'erro'
          ? '#ef4444'
          : isLight
            ? '#6B7280'
            : '#9CA3AF'

  function abrirPainel() {
    if (!documentId && !text) return
    abrir({
      documentId: documentId || `local-preview`,
      title: titleState,
      text,
      agentType: agent,
      clientName: clientName || null,
      clientId,
      revisaoStatus,
    })
  }

  // `done` no PeticaoChatCard reduz tipografia — mantemos false e usamos o próprio conteúdo.
  return (
    <PeticaoChatCard
      isLight={isLight}
      title={titleState}
      subtitle={[tipoLabel, clientName || null].filter(Boolean).join(' · ') || undefined}
      done={false}
    >
      {streaming ? (
        <div className="space-y-1">
          <StatusAnimado ativo etapas={ETAPAS_GERAR_PETICAO} variante="inline" />
          <p className="text-[11px]" style={{ color: '#888' }}>
            ESC cancela
          </p>
        </div>
      ) : null}

      {loading && !streaming ? (
        <StatusAnimado
          ativo
          etapas={['Lendo os dados', 'Montando o cartão', 'Quase pronto']}
          variante="inline"
        />
      ) : null}

      {(error || erroLoad) && !streaming && !loading && (
        <p className="text-xs" style={{ color: '#ef4444' }}>
          {error || erroLoad}
        </p>
      )}

      {!loading && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold"
              style={{
                background: `${corStatus}22`,
                color: corStatus,
                border: `1px solid ${corStatus}55`,
              }}
            >
              {revisaoEmAndamento(revisaoStatus) ? (
                <Loader2 size={10} className="animate-spin" />
              ) : null}
              {rev.label}
            </span>
            {tipoLabel ? (
              <span style={{ color: isLight ? '#6B7280' : '#9CA3AF' }}>{tipoLabel}</span>
            ) : null}
            {clientName ? (
              <span style={{ color: isLight ? '#6B7280' : '#9CA3AF' }}>
                Cliente: {clientName}
              </span>
            ) : null}
          </div>

          {pontosResumo.length > 0 ? (
            <ul className="space-y-1">
              {pontosResumo.map((p, i) => (
                <li
                  key={i}
                  className="flex items-start gap-1.5 text-[11px] leading-snug"
                  style={{ color: isLight ? '#92400E' : '#FBBF24' }}
                >
                  <AlertTriangle size={11} className="mt-0.5 flex-shrink-0" />
                  <span className="line-clamp-2">{p}</span>
                </li>
              ))}
              {pontos.length > pontosResumo.length ? (
                <li className="text-[10px]" style={{ color: '#888' }}>
                  +{pontos.length - pontosResumo.length} ponto(s) no painel
                </li>
              ) : null}
            </ul>
          ) : null}

          {linhas.length > 0 ? (
            <div
              className="relative rounded-xl px-3 py-2 overflow-hidden"
              style={{
                background: isLight ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.03)',
                border: `1px solid ${isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.08)'}`,
              }}
            >
              <pre
                className="text-[11px] leading-relaxed whitespace-pre-wrap font-sans m-0"
                style={{
                  color: isLight ? '#4B5563' : '#A1A1AA',
                  opacity: 0.55,
                  maskImage:
                    'linear-gradient(to bottom, black 0%, black 55%, transparent 100%)',
                  WebkitMaskImage:
                    'linear-gradient(to bottom, black 0%, black 55%, transparent 100%)',
                }}
              >
                {linhas.join('\n')}
              </pre>
            </div>
          ) : !streaming && !loading ? (
            <p className="text-[11px]" style={{ color: '#888' }}>
              Prévia indisponível — abra o documento no painel.
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              disabled={!documentId && !text}
              onClick={abrirPainel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold disabled:opacity-40"
              style={{
                background: 'var(--form-btn-primary-bg, #D9A21B)',
                color: 'var(--form-btn-primary-text, #18213A)',
              }}
            >
              <Eye size={12} /> Ver documento
            </button>

            {documentId ? (
              <Link
                href={`/documentos?id=${documentId}`}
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

            {text && documentId ? (
              <div className="flex flex-wrap items-center gap-2">
                <FileText size={14} color="#D4AF37" className="flex-shrink-0" />
                <DownloadButtons
                  text={text}
                  fileName={nomeArquivo}
                  agentType={agent}
                  documentId={documentId}
                  revisaoStatus={revisaoStatus}
                  onTentarDeNovo={() => {
                    void fetch('/api/revisao-documento', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ documentId }),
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
              </div>
            ) : null}

            {onAvaliar && documentId ? (
              <button
                type="button"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold"
                style={{ background: 'rgba(212,175,55,0.12)', color: '#D4AF37' }}
                onClick={onAvaliar}
              >
                Avaliar
              </button>
            ) : null}
          </div>
        </div>
      )}
    </PeticaoChatCard>
  )
}
