'use client'

/**
 * Cartão de entrega Seguro-Defeso no chat: petição + folha de rosto.
 */

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Paperclip,
} from 'lucide-react'
import { createBrowserClient } from '@supabase/ssr'
import { PeticaoChatCard } from '@/components/ia/peticao/PeticaoChatCard'
import { AGENT_SEGURO_DEFESO } from '@/lib/seguro-defeso/constantes'
import {
  nomeArquivoFolhaRosto,
  nomeArquivoPeticaoInicial,
} from '@/lib/seguro-defeso/nomes'
import type { Database } from '@/lib/supabase/database.types'

export type SeguroDefesoGeradoCardProps = {
  documentId: string | null
  title: string
  resumo?: { nome: string; der: string; valor: string } | null
  avisoTeste?: string | null
  avisoFiguras?: string | null
  /** Ex.: "Assumi Não em: notificação orçamentária, …" */
  linhaAssumidos?: string | null
  hrefResultado?: string | null
  formDataProp?: Record<string, string> | null
  textoProp?: string | null
  isLight?: boolean
  onAnexarFiguras?: () => void
  onTentarDeNovo?: () => void
  /** 401 real — link para login preservando a conversa. */
  onEntrarDeNovo?: () => void
  erro?: string | null
  codigo?: 'unauthorized' | null
}

function baixarBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  URL.revokeObjectURL(url)
}

export function SeguroDefesoGeradoCard({
  documentId,
  title,
  resumo,
  avisoTeste,
  avisoFiguras,
  linhaAssumidos = null,
  hrefResultado,
  formDataProp = null,
  textoProp = null,
  isLight = false,
  onAnexarFiguras,
  onTentarDeNovo,
  onEntrarDeNovo,
  erro = null,
  codigo = null,
}: SeguroDefesoGeradoCardProps) {
  const [texto, setTexto] = useState(textoProp || '')
  const [formData, setFormData] = useState<Record<string, string>>(
    formDataProp || {},
  )
  const [loading, setLoading] = useState(Boolean(documentId) && !textoProp)
  const [baixando, setBaixando] = useState<
    'peticao' | 'folha' | 'tudo' | null
  >(null)
  const [erroLocal, setErroLocal] = useState<string | null>(null)
  /** Falha da geração (sem documento) — não confundir com erro de download. */
  const geracaoFalhou = Boolean(erro) && !documentId

  useEffect(() => {
    if (!documentId) {
      setLoading(false)
      return
    }
    if (textoProp && formDataProp) {
      setLoading(false)
      return
    }
    let cancel = false
    ;(async () => {
      setLoading(true)
      try {
        const supabase = createBrowserClient<Database>(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        )
        const { data, error: qErr } = await supabase
          .from('documents')
          .select('title, content, form_data')
          .eq('id', documentId)
          .maybeSingle()
        if (cancel) return
        if (qErr || !data) {
          setErroLocal('Não foi possível carregar o documento.')
          return
        }
        if (!textoProp) setTexto(String(data.content || ''))
        if (!formDataProp && data.form_data && typeof data.form_data === 'object') {
          const fd: Record<string, string> = {}
          for (const [k, v] of Object.entries(
            data.form_data as Record<string, unknown>,
          )) {
            fd[k] = v == null ? '' : String(v)
          }
          setFormData(fd)
        }
      } catch {
        if (!cancel) setErroLocal('Falha ao carregar o documento.')
      } finally {
        if (!cancel) setLoading(false)
      }
    })()
    return () => {
      cancel = true
    }
  }, [documentId, textoProp, formDataProp])

  const nomeCliente = resumo?.nome || formData.nome || 'Cliente'
  const filePeticao = nomeArquivoPeticaoInicial(nomeCliente)
  const fileFolha = nomeArquivoFolhaRosto(nomeCliente)

  const baixarPeticao = useCallback(async () => {
    if (!texto) {
      setErroLocal('Texto da petição indisponível.')
      return
    }
    setBaixando('peticao')
    setErroLocal(null)
    try {
      const res = await fetch('/api/gerar-documento-docx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: texto,
          agentType: AGENT_SEGURO_DEFESO,
          fileName: filePeticao,
          documentId,
        }),
      })
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(err.error || 'Falha ao gerar .docx da petição')
      }
      baixarBlob(await res.blob(), filePeticao)
    } catch (e) {
      setErroLocal(e instanceof Error ? e.message : 'Erro no download')
    } finally {
      setBaixando(null)
    }
  }, [texto, filePeticao, documentId])

  const baixarFolha = useCallback(async () => {
    if (!Object.keys(formData).length) {
      setErroLocal('Dados da folha indisponíveis.')
      return
    }
    setBaixando('folha')
    setErroLocal(null)
    try {
      const res = await fetch('/api/seguro-defeso/folha-rosto', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ formData, previewOnly: false }),
      })
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(err.error || 'Falha ao gerar folha de rosto')
      }
      baixarBlob(await res.blob(), fileFolha)
    } catch (e) {
      setErroLocal(e instanceof Error ? e.message : 'Erro no download')
    } finally {
      setBaixando(null)
    }
  }, [formData, fileFolha])

  const baixarTudo = useCallback(async () => {
    setBaixando('tudo')
    setErroLocal(null)
    try {
      await baixarPeticao()
      await baixarFolha()
    } finally {
      setBaixando(null)
    }
  }, [baixarPeticao, baixarFolha])

  const hrefEditor = documentId ? `/documentos/${documentId}` : null
  const hrefRes =
    hrefResultado ||
    (documentId
      ? `/gerar-peca?tab=fluxos&agent=${AGENT_SEGURO_DEFESO}&resultado=${encodeURIComponent(documentId)}`
      : `/gerar-peca?tab=fluxos&agent=${AGENT_SEGURO_DEFESO}`)

  if (geracaoFalhou) {
    const msgErro = erro || 'Não consegui gerar a petição. Tente de novo.'
    const sessaoExpirada = codigo === 'unauthorized'
    return (
      <PeticaoChatCard
        isLight={isLight}
        title="Falha na geração"
        error
      >
        <div className="space-y-3">
          <p className="text-xs leading-relaxed" style={{ color: '#EF4444' }}>
            {msgErro}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {sessaoExpirada && onEntrarDeNovo ? (
              <button
                type="button"
                className="px-3 py-1.5 rounded-lg text-[11px] font-bold"
                style={{ background: '#D4AF37', color: '#18213A' }}
                onClick={onEntrarDeNovo}
              >
                Entrar de novo
              </button>
            ) : null}
            {!sessaoExpirada && onTentarDeNovo ? (
              <button
                type="button"
                className="px-3 py-1.5 rounded-lg text-[11px] font-bold"
                style={{ background: '#D4AF37', color: '#18213A' }}
                onClick={onTentarDeNovo}
              >
                Tentar de novo
              </button>
            ) : null}
            {sessaoExpirada && onTentarDeNovo ? (
              <button
                type="button"
                className="px-3 py-1.5 rounded-lg text-[11px] font-bold"
                style={{
                  border: '1px solid rgba(212,175,55,0.45)',
                  color: '#D4AF37',
                }}
                onClick={onTentarDeNovo}
              >
                Tentar de novo
              </button>
            ) : null}
          </div>
        </div>
      </PeticaoChatCard>
    )
  }

  return (
    <PeticaoChatCard isLight={isLight} title={title || 'Seguro-Defeso'} done>
      <div className="space-y-2">
        {resumo ? (
          <p
            className="text-xs leading-relaxed"
            style={{ color: isLight ? '#444' : '#bbb' }}
          >
            {resumo.nome}; DER {resumo.der}; {resumo.valor}
          </p>
        ) : null}

        {linhaAssumidos ? (
          <p className="text-[11px]" style={{ color: isLight ? '#666' : '#aaa' }}>
            {linhaAssumidos}
          </p>
        ) : null}
        {avisoTeste ? (
          <p className="text-[11px]" style={{ color: '#D4AF37' }}>
            {avisoTeste}
          </p>
        ) : null}
        {avisoFiguras ? (
          <p className="text-[11px]" style={{ color: '#D4AF37' }}>
            {avisoFiguras}
          </p>
        ) : null}

        {loading ? (
          <p className="text-[11px] flex items-center gap-1.5" style={{ color: '#888' }}>
            <Loader2 size={12} className="animate-spin" /> Carregando documento…
          </p>
        ) : null}

        {erroLocal ? (
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-red-500">
            <span>{erroLocal}</span>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            disabled={!!baixando || !texto}
            onClick={() => void baixarPeticao()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold disabled:opacity-40"
            style={{ background: '#D4AF37', color: '#18213A' }}
          >
            {baixando === 'peticao' ? (
              <Loader2 size={12} className="animate-spin" />
            ) : (
              <Download size={12} />
            )}
            Baixar petição .docx
          </button>
          <button
            type="button"
            disabled={!!baixando || !Object.keys(formData).length}
            onClick={() => void baixarFolha()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold disabled:opacity-40"
            style={{
              border: '1px solid rgba(212,175,55,0.35)',
              color: '#D4AF37',
              background: 'rgba(212,175,55,0.08)',
            }}
          >
            {baixando === 'folha' ? (
              <Loader2 size={12} className="animate-spin" />
            ) : (
              <FileText size={12} />
            )}
            Baixar folha de rosto
          </button>
          <button
            type="button"
            disabled={!!baixando || !texto}
            onClick={() => void baixarTudo()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold disabled:opacity-40"
            style={{
              border: '1px solid rgba(212,175,55,0.35)',
              color: isLight ? '#333' : '#ddd',
            }}
          >
            {baixando === 'tudo' ? (
              <Loader2 size={12} className="animate-spin" />
            ) : (
              <Download size={12} />
            )}
            Baixar tudo
          </button>
          {hrefEditor ? (
            <Link
              href={hrefEditor}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold"
              style={{
                border: '1px solid rgba(212,175,55,0.35)',
                color: '#D4AF37',
              }}
            >
              <ExternalLink size={11} /> Abrir no editor
            </Link>
          ) : null}
          <Link
            href={hrefRes}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold"
            style={{ color: isLight ? '#666' : '#aaa' }}
          >
            Tela de resultado (4 abas)
          </Link>
          {avisoFiguras && onAnexarFiguras ? (
            <button
              type="button"
              onClick={onAnexarFiguras}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold"
              style={{ color: '#D4AF37' }}
            >
              <Paperclip size={11} /> Anexar figuras
            </button>
          ) : null}
        </div>
      </div>
    </PeticaoChatCard>
  )
}

export function SeguroDefesoFaltandoCard({
  prompt,
  faltantes,
  assumirNao = [],
  isLight = false,
  done = false,
}: {
  prompt: string
  faltantes: Array<{ campo: string; label: string }>
  assumirNao?: string[]
  isLight?: boolean
  /** Após geração bem-sucedida da mesma rodada — recolhe / marca resolvido. */
  done?: boolean
}) {
  const cor = isLight ? '#333' : '#ccc'
  const muted = isLight ? '#444' : '#bbb'
  if (done) {
    return (
      <PeticaoChatCard
        isLight={isLight}
        title="Seguro-Defeso — dados completados"
        subtitle="Pendências desta rodada resolvidas"
        done
      >
        <p className="text-xs" style={{ color: muted }}>
          {faltantes.length
            ? `Resolvido: ${faltantes.map((f) => f.label).join(', ')}.`
            : 'As pendências desta rodada foram resolvidas.'}
        </p>
      </PeticaoChatCard>
    )
  }
  return (
    <PeticaoChatCard
      isLight={isLight}
      title="Seguro-Defeso — faltam dados"
      done={false}
    >
      <p className="text-xs mb-2 font-semibold" style={{ color: muted }}>
        Faltam (obrigatórios):
      </p>
      <ul className="text-xs space-y-1 mb-3" style={{ color: cor }}>
        {faltantes.length ? (
          faltantes.map((f) => <li key={f.campo}>• {f.label}</li>)
        ) : (
          <li>• (nenhum)</li>
        )}
      </ul>
      {assumirNao.length > 0 ? (
        <>
          <p className="text-xs mb-2 font-semibold" style={{ color: muted }}>
            Vou assumir como Não:
          </p>
          <ul className="text-xs space-y-1 mb-3" style={{ color: cor }}>
            {assumirNao.map((l) => (
              <li key={l}>• {l}</li>
            ))}
          </ul>
        </>
      ) : null}
      <p className="text-xs" style={{ color: muted }}>
        {prompt.includes('não dá para gerar')
          ? prompt
          : 'Se não for mandar mais nada, responda Gerar e eu gero agora.'}
      </p>
    </PeticaoChatCard>
  )
}
