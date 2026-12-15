'use client'

/**
 * Cartão de entrega Seguro-Defeso no chat: petição + folha de rosto.
 * Dados vêm do tool card estruturado (documentoId) — não do texto da IA.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
} from 'react'
import Link from 'next/link'
import {
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Paperclip,
} from 'lucide-react'
import { createBrowserClient } from '@supabase/ssr'
import {
  ChatReplyChips,
  type ChatReplyChip,
} from '@/components/ia/ChatReplyChips'
import { PeticaoChatCard } from '@/components/ia/peticao/PeticaoChatCard'
import { AGENT_SEGURO_DEFESO } from '@/lib/seguro-defeso/constantes'
import {
  CHAVE_FORM_POSICAO_FOLHA,
  normalizarPosicaoFolha,
  nomesArquivosFolha,
  type PosicaoFolhaRosto,
} from '@/lib/folha-rosto/posicao'
import { montarEntregaFolhaRosto } from '@/lib/folha-rosto/entregar'
import { asDbPatch } from '@/lib/supabase/as-db-patch'
import type { Database } from '@/lib/supabase/database.types'

export type SeguroDefesoGeradoCardProps = {
  documentId: string | null
  title: string
  resumo?: { nome: string; der: string; valor: string } | null
  avisoTeste?: string | null
  avisoFiguras?: string | null
  avisos?: string[]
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
  /** Chips de próximos passos (Abrir, Baixar, Folha capa, E-mail…). */
  onChipProximoPasso?: (value: string) => void
}

function baixarBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  URL.revokeObjectURL(url)
}

function btnSecundarioStyle(isLight: boolean): CSSProperties {
  return {
    border: '1px solid rgba(212,175,55,0.35)',
    color: isLight ? '#333' : '#D4AF37',
    background: 'rgba(212,175,55,0.08)',
    minHeight: 48,
  }
}

export function SeguroDefesoGeradoCard({
  documentId,
  title,
  resumo,
  avisoTeste,
  avisoFiguras,
  avisos: avisosProp,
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
  onChipProximoPasso,
}: SeguroDefesoGeradoCardProps) {
  const [texto, setTexto] = useState(textoProp || '')
  const [formData, setFormData] = useState<Record<string, string>>(
    formDataProp || {},
  )
  const [loading, setLoading] = useState(Boolean(documentId) && !textoProp)
  const [baixando, setBaixando] = useState<
    'peticao' | 'folha' | 'tudo' | 'capa' | null
  >(null)
  const [erroLocal, setErroLocal] = useState<string | null>(null)
  const [avisosAbertos, setAvisosAbertos] = useState(false)
  /** Falha da geração (sem documento) — não confundir com erro de download. */
  const geracaoFalhou = Boolean(erro) && !documentId

  const avisos = useMemo(() => {
    const fromProp = (avisosProp || []).map((a) => a.trim()).filter(Boolean)
    if (fromProp.length) return fromProp
    const legacy = [avisoTeste, avisoFiguras]
      .map((a) => (a || '').trim())
      .filter(Boolean)
    return legacy
  }, [avisosProp, avisoTeste, avisoFiguras])

  useEffect(() => {
    if (!documentId) {
      setLoading(false)
      return
    }
    if (textoProp && formDataProp && Object.keys(formDataProp).length) {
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
        if (
          (!formDataProp || !Object.keys(formDataProp).length) &&
          data.form_data &&
          typeof data.form_data === 'object'
        ) {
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
  const posicaoFolha = normalizarPosicaoFolha(
    formData[CHAVE_FORM_POSICAO_FOLHA] || formData.posicao_folha_rosto,
  )
  const nomesFolha = nomesArquivosFolha(nomeCliente)
  const modoCapa = posicaoFolha === 'capa'

  const baixarPeticaoBlob = useCallback(async (): Promise<Blob> => {
    if (!texto) throw new Error('Texto da petição indisponível.')
    const res = await fetch('/api/gerar-documento-docx', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: texto,
        agentType: AGENT_SEGURO_DEFESO,
        fileName: nomesFolha.peticao.replace(/\.docx$/i, ''),
        documentId,
      }),
    })
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string }
      throw new Error(err.error || 'Falha ao gerar .docx da petição')
    }
    return res.blob()
  }, [texto, nomesFolha.peticao, documentId])

  const baixarFolhaBlob = useCallback(async (): Promise<Blob> => {
    if (!Object.keys(formData).length) {
      throw new Error('Dados da folha indisponíveis.')
    }
    const { fetchFolhaRostoDocx } = await import(
      '@/lib/seguro-defeso/fetch-folha-rosto'
    )
    const { blob } = await fetchFolhaRostoDocx({
      formData,
      documentId,
    })
    return blob
  }, [formData, documentId])

  const montarEntregaDownload = useCallback(async () => {
    const [pet, folha] = await Promise.all([
      baixarPeticaoBlob(),
      baixarFolhaBlob(),
    ])
    const petBuf = Buffer.from(await pet.arrayBuffer())
    const folhaBuf = Buffer.from(await folha.arrayBuffer())
    return montarEntregaFolhaRosto({
      posicao: posicaoFolha,
      folhaBuf,
      peticaoBuf: petBuf,
      nomeBase: nomeCliente,
    })
  }, [posicaoFolha, nomeCliente, baixarPeticaoBlob, baixarFolhaBlob])

  const persistirPosicaoFolha = useCallback(
    async (nova: PosicaoFolhaRosto) => {
      const normalizada = normalizarPosicaoFolha(nova)
      const next = { ...formData, [CHAVE_FORM_POSICAO_FOLHA]: normalizada }
      setFormData(next)
      if (!documentId) return
      const supabase = createBrowserClient<Database>(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      )
      await supabase
        .from('documents')
        .update(
          asDbPatch<'documents'>({
            form_data: next,
            folha_rosto_posicao: normalizada,
          }),
        )
        .eq('id', documentId)
    },
    [formData, documentId],
  )

  const baixarPeticao = useCallback(async () => {
    setBaixando('peticao')
    setErroLocal(null)
    try {
      baixarBlob(await baixarPeticaoBlob(), nomesFolha.peticao)
    } catch (e) {
      setErroLocal(e instanceof Error ? e.message : 'Erro no download')
    } finally {
      setBaixando(null)
    }
  }, [baixarPeticaoBlob, nomesFolha.peticao])

  const baixarFolha = useCallback(async () => {
    setBaixando('folha')
    setErroLocal(null)
    try {
      baixarBlob(await baixarFolhaBlob(), nomesFolha.folha)
    } catch {
      setErroLocal(
        'Não foi possível gerar a folha de rosto agora. Tentar de novo',
      )
    } finally {
      setBaixando(null)
    }
  }, [baixarFolhaBlob, nomesFolha.folha])

  const baixarCapa = useCallback(async () => {
    setBaixando('capa')
    setErroLocal(null)
    try {
      const entrega = await montarEntregaDownload()
      const arquivo = entrega.arquivos[0]
      if (!arquivo) throw new Error('Falha ao montar arquivo')
      baixarBlob(
        new Blob([new Uint8Array(arquivo.buffer)], {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        }),
        arquivo.nome,
      )
    } catch (e) {
      setErroLocal(e instanceof Error ? e.message : 'Erro no download')
    } finally {
      setBaixando(null)
    }
  }, [montarEntregaDownload])

  const baixarTudo = useCallback(async () => {
    setBaixando('tudo')
    setErroLocal(null)
    try {
      const entrega = await montarEntregaDownload()
      if (modoCapa) {
        const arquivo = entrega.arquivos[0]
        if (!arquivo) throw new Error('Falha ao montar arquivo')
        baixarBlob(
          new Blob([new Uint8Array(arquivo.buffer)], {
            type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          }),
          arquivo.nome,
        )
        return
      }
      if (!entrega.zip) throw new Error('Falha ao montar .zip')
      baixarBlob(
        new Blob([new Uint8Array(entrega.zip)], { type: 'application/zip' }),
        nomesFolha.zip,
      )
    } catch (e) {
      setErroLocal(e instanceof Error ? e.message : 'Erro no download')
    } finally {
      setBaixando(null)
    }
  }, [modoCapa, montarEntregaDownload, nomesFolha.zip])

  const hrefDoc =
    documentId
      ? `/documentos/${documentId}`
      : hrefResultado && hrefResultado.startsWith('/documentos/')
        ? hrefResultado
        : null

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

  const tituloCard =
    title?.trim() && !/^petição seguro-defeso$/i.test(title.trim())
      ? title
      : 'Petição e folha de rosto prontas'

  const podeBaixar = Boolean(texto) && Object.keys(formData).length > 0 && !loading

  return (
    <PeticaoChatCard isLight={isLight} title={tituloCard} done>
      <div className="space-y-3">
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

        {avisos.length > 0 ? (
          <div
            className="rounded-lg overflow-hidden"
            style={{
              border: '1px solid rgba(212,175,55,0.35)',
              background: 'rgba(212,175,55,0.06)',
            }}
          >
            <button
              type="button"
              className="w-full flex items-center justify-between gap-2 px-3 py-2 text-[11px] font-bold"
              style={{ color: '#D4AF37' }}
              onClick={() => setAvisosAbertos((v) => !v)}
              aria-expanded={avisosAbertos}
            >
              <span>Atenção ({avisos.length})</span>
              {avisosAbertos ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
            {avisosAbertos ? (
              <ul
                className="px-3 pb-2 text-[11px] space-y-1.5"
                style={{ color: isLight ? '#555' : '#ccc' }}
              >
                {avisos.map((a) => (
                  <li key={a}>• {a}</li>
                ))}
              </ul>
            ) : null}
          </div>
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

        {hrefDoc ? (
          <Link
            href={hrefDoc}
            className="inline-flex w-full items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-bold"
            style={{
              background: '#D4AF37',
              color: '#18213A',
              minHeight: 48,
            }}
          >
            <ExternalLink size={16} /> Abrir documento
          </Link>
        ) : null}

        <ChatReplyChips
          isLight={isLight}
          chips={[
            modoCapa
              ? {
                  label: 'Trocar para separada',
                  value: 'folha_separada',
                }
              : {
                  label: 'Trocar para capa',
                  value: 'folha_capa',
                },
          ]}
          onSelect={(v) => {
            if (v === 'folha_capa') {
              void persistirPosicaoFolha('capa')
              return
            }
            if (v === 'folha_separada') {
              void persistirPosicaoFolha('separada')
            }
          }}
        />

        <div className="flex flex-col gap-2 pt-0.5">
          {modoCapa ? (
            <button
              type="button"
              disabled={!!baixando || !podeBaixar}
              onClick={() => void baixarCapa()}
              className="inline-flex w-full items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-[12px] font-bold disabled:opacity-40"
              style={btnSecundarioStyle(isLight)}
            >
              {baixando === 'capa' || baixando === 'tudo' ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Download size={14} />
              )}
              Baixar petição com folha (.docx)
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={!!baixando || !podeBaixar}
                onClick={() => void baixarPeticao()}
                className="inline-flex w-full items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-[12px] font-bold disabled:opacity-40"
                style={btnSecundarioStyle(isLight)}
              >
                {baixando === 'peticao' ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Download size={14} />
                )}
                Baixar petição (.docx)
              </button>
              <button
                type="button"
                disabled={!!baixando || !podeBaixar}
                onClick={() => void baixarFolha()}
                className="inline-flex w-full items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-[12px] font-bold disabled:opacity-40"
                style={btnSecundarioStyle(isLight)}
              >
                {baixando === 'folha' ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <FileText size={14} />
                )}
                Baixar folha de rosto (.docx)
              </button>
              <button
                type="button"
                disabled={!!baixando || !podeBaixar}
                onClick={() => void baixarTudo()}
                className="inline-flex w-full items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-[12px] font-bold disabled:opacity-40"
                style={btnSecundarioStyle(isLight)}
              >
                {baixando === 'tudo' ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Download size={14} />
                )}
                Baixar tudo (.zip)
              </button>
            </>
          )}
          {avisos.some((a) => /figura/i.test(a)) && onAnexarFiguras ? (
            <button
              type="button"
              onClick={onAnexarFiguras}
              className="inline-flex w-full items-center justify-center gap-1 px-2.5 py-2.5 rounded-lg text-[12px] font-bold"
              style={{ color: '#D4AF37', minHeight: 48 }}
            >
              <Paperclip size={14} /> Anexar figuras
            </button>
          ) : null}
        </div>

        {onChipProximoPasso ? (
          <ChatReplyChips
            isLight={isLight}
            onSelect={(v) => {
              if (v === 'baixar_docx') {
                void (modoCapa ? baixarCapa() : baixarPeticao())
                return
              }
              if (v === 'folha_capa') {
                void persistirPosicaoFolha('capa')
                return
              }
              if (v === 'folha_separada') {
                void persistirPosicaoFolha('separada')
                return
              }
              onChipProximoPasso(v)
            }}
            chips={
              [
                hrefDoc
                  ? { label: 'Abrir documento', value: 'abrir_documento', primary: true }
                  : null,
                { label: 'Baixar .docx', value: 'baixar_docx' },
                modoCapa
                  ? {
                      label: 'Trocar para separada',
                      value: 'folha_separada',
                    }
                  : {
                      label: 'Trocar para capa',
                      value: 'folha_capa',
                    },
                { label: 'Enviar por e-mail', value: 'enviar_email' },
              ].filter(Boolean) as ChatReplyChip[]
            }
          />
        ) : null}
      </div>
    </PeticaoChatCard>
  )
}

export function SeguroDefesoFaltandoCard({
  prompt,
  faltantes,
  assumirNao = [],
  perguntarFolha = false,
  isLight = false,
  done = false,
  onResponderChip,
  titulo = 'Seguro-Defeso — faltam dados',
  tituloResolvido = 'Seguro-Defeso — resolvido',
}: {
  prompt: string
  faltantes: Array<{ campo: string; label: string; opcoes?: string[] }>
  assumirNao?: string[]
  perguntarFolha?: boolean
  isLight?: boolean
  /** Após geração bem-sucedida da mesma rodada — recolhe / marca resolvido. */
  done?: boolean
  /** Clique em chip → envia texto no chat. */
  onResponderChip?: (texto: string) => void
  titulo?: string
  tituloResolvido?: string
}) {
  const cor = isLight ? '#333' : '#ccc'
  const muted = isLight ? '#444' : '#bbb'
  if (done) {
    return (
      <PeticaoChatCard
        isLight={isLight}
        title={tituloResolvido}
        subtitle={
          faltantes.length
            ? `Pendências resolvidas: ${faltantes.map((f) => f.label).join(', ')}`
            : 'Pendências desta rodada resolvidas'
        }
        done
      />
    )
  }

  return (
    <PeticaoChatCard
      isLight={isLight}
      title={titulo}
      done={false}
    >
      <p className="text-xs mb-2 font-semibold" style={{ color: muted }}>
        Faltam (obrigatórios):
      </p>
      <ul className="text-xs space-y-2 mb-3" style={{ color: cor }}>
        {faltantes.length ? (
          faltantes.map((f) => (
            <li key={f.campo}>
              <span>• {f.label}</span>
              {f.opcoes && f.opcoes.length > 0 && onResponderChip ? (
                <ChatReplyChips
                  isLight={isLight}
                  chips={f.opcoes.map((o) => ({
                    label: o,
                    value: `${f.label}: ${o}`,
                  }))}
                  onSelect={(v) => onResponderChip(v)}
                />
              ) : f.opcoes && f.opcoes.length > 0 ? (
                <p
                  className="pl-3 pt-0.5 text-[10px] leading-snug"
                  style={{ color: muted }}
                >
                  Opções: {f.opcoes.join('; ')}
                </p>
              ) : null}
            </li>
          ))
        ) : (
          <li>• (nenhum)</li>
        )}
      </ul>
      {assumirNao.length > 0 ? (
        <>
          <p className="text-xs mb-2 font-semibold" style={{ color: muted }}>
            Vou assumir como Não (ou escolha):
          </p>
          <ul className="text-xs space-y-2 mb-3" style={{ color: cor }}>
            {assumirNao.map((l) => (
              <li key={l}>
                <span>• {l}</span>
                {onResponderChip ? (
                  <ChatReplyChips
                    isLight={isLight}
                    chips={[
                      { label: 'Sim', value: `${l}: sim` },
                      { label: 'Não', value: `${l}: não` },
                    ]}
                    onSelect={(v) => onResponderChip(v)}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {perguntarFolha && onResponderChip ? (
        <div className="mb-3">
          <p className="text-xs mb-1 font-semibold" style={{ color: muted }}>
            Folha de rosto:
          </p>
          <ChatReplyChips
            isLight={isLight}
            chips={[
              {
                label: 'Na primeira página',
                value: 'Folha de rosto: capa',
              },
              {
                label: 'Separada',
                value: 'Folha de rosto: separada',
                primary: true,
              },
            ]}
            onSelect={(v) => onResponderChip(v)}
          />
        </div>
      ) : null}

      <p className="text-xs" style={{ color: muted }}>
        {faltantes.length
          ? 'Responda com esses dados e eu gero.'
          : prompt.includes('não dá para gerar')
            ? prompt
            : 'Se não for mandar mais nada, responda Gerar e eu gero agora.'}
      </p>

      {onResponderChip ? (
        <ChatReplyChips
          isLight={isLight}
          className="mt-3"
          chips={[
            { label: 'Gerar agora', value: 'Gerar', primary: true },
            {
              label: 'Vou mandar mais dados',
              value: 'Vou mandar mais dados',
            },
          ]}
          onSelect={(v) => onResponderChip(v)}
        />
      ) : null}
    </PeticaoChatCard>
  )
}
