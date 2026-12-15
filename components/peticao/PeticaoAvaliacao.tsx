'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { ChevronDown, ChevronRight, Scale, Shield, Sparkles } from 'lucide-react'
import {
  StatusAnimado,
  ETAPAS_AVALIACAO_PECA,
} from '@/components/ui/StatusAnimado'
import { criarVersao } from '@/lib/editor/versoes'
import type {
  AvaliacaoPeca,
  HistoricoAvaliacaoResumo,
  ModoAvaliacao,
  SugestaoMelhoria,
} from '@/lib/ia/avaliacao-peca'
import type { Database } from '@/lib/supabase/database.types'

const supabaseBrowser = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

const TIMEOUT_CLIENTE_MS = 90_000

type Props = {
  text: string
  onTextChange: (text: string) => void
  documentId?: string | null
  agentType?: string | null
  dadosCaso?: Record<string, string> | null
  anexosTexto?: string | null
  isLight?: boolean
  /** Se true, dispara avaliação ao montar (ex.: chip Avaliar). */
  autoStart?: boolean
  modoInicial?: ModoAvaliacao
  lawyerId?: string | null
  officeId?: string | null
}

type CorrecaoAplicada = {
  id: string
  titulo: string
  atual: string
  proposto: string
}

function fmtNota(n: number): string {
  return n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
}

function corForca(f: string): string {
  if (f === 'forte') return '#22C55E'
  if (f === 'fraco') return '#F87171'
  return '#EAB308'
}

function aplicarReplace(base: string, atual: string, proposto: string): string | null {
  if (!atual || !base.includes(atual)) return null
  return base.replace(atual, proposto)
}

/**
 * Card "Avaliação da peça" — notas, riscos, correções de forma auto-aplicadas,
 * sugestões de mérito com [Aplicar]/[Ignorar].
 */
export function PeticaoAvaliacao({
  text,
  onTextChange,
  documentId = null,
  agentType = null,
  dadosCaso = null,
  anexosTexto = null,
  isLight = false,
  autoStart = false,
  modoInicial = 'avaliar',
  lawyerId = null,
  officeId = null,
}: Props) {
  const [modo, setModo] = useState<ModoAvaliacao>(modoInicial)
  const [loading, setLoading] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [erroHttp, setErroHttp] = useState<number | null>(null)
  const [avaliacao, setAvaliacao] = useState<AvaliacaoPeca | null>(null)
  const [comparacao, setComparacao] = useState<string | null>(null)
  const [historico, setHistorico] = useState<HistoricoAvaliacaoResumo[]>([])
  const [correcoesAuto, setCorrecoesAuto] = useState<CorrecaoAplicada[]>([])
  const [textoAntesAuto, setTextoAntesAuto] = useState<string | null>(null)
  const [listaAberta, setListaAberta] = useState(false)
  const avaliandoRef = useRef(false)

  const muted = isLight ? '#666' : '#888'
  const border = isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)'
  const cardBg = isLight ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.04)'

  const carregarHistorico = useCallback(async () => {
    if (!documentId) return
    try {
      const res = await fetch(`/api/peticao-avaliar?documentId=${encodeURIComponent(documentId)}`)
      const ct = res.headers.get('content-type') || ''
      if (!res.ok || !ct.includes('application/json')) return
      const data = (await res.json()) as {
        historico?: HistoricoAvaliacaoResumo[]
        comparacao?: string
      }
      if (Array.isArray(data.historico)) {
        setHistorico(data.historico)
        if (data.comparacao) setComparacao(data.comparacao)
      }
    } catch {
      /* ignore */
    }
  }, [documentId])

  useEffect(() => {
    void carregarHistorico()
  }, [carregarHistorico])

  const podeAvaliar = Boolean(text.trim() || documentId)

  const aplicarCorrecoesForma = useCallback(
    async (aval: AvaliacaoPeca, textoBase: string) => {
      const deForma = aval.sugestoes.filter(
        (s) => s.categoria === 'forma' && s.status === 'pendente' && s.atual && s.proposto,
      )
      if (deForma.length === 0) {
        setCorrecoesAuto([])
        setTextoAntesAuto(null)
        return aval
      }

      if (documentId && lawyerId) {
        await criarVersao({
          document_id: documentId,
          lawyer_id: lawyerId,
          office_id: officeId,
          conteudo: textoBase,
          origem: 'correcao_automatica',
          rotulo: 'Antes da correção automática',
        })
      }

      let novo = textoBase
      const aplicadas: CorrecaoAplicada[] = []
      const idsAplicados = new Set<string>()

      for (const sug of deForma) {
        const next = aplicarReplace(novo, sug.atual, sug.proposto)
        if (next == null) continue
        novo = next
        aplicadas.push({
          id: sug.id,
          titulo: sug.titulo,
          atual: sug.atual,
          proposto: sug.proposto,
        })
        idsAplicados.add(sug.id)
      }

      if (aplicadas.length === 0) {
        setCorrecoesAuto([])
        setTextoAntesAuto(null)
        return aval
      }

      setTextoAntesAuto(textoBase)
      setCorrecoesAuto(aplicadas)
      setListaAberta(false)
      onTextChange(novo)
      if (documentId) {
        await supabaseBrowser.from('documents').update({ content: novo }).eq('id', documentId)
      }

      return {
        ...aval,
        sugestoes: aval.sugestoes.map((s) =>
          idsAplicados.has(s.id) ? { ...s, status: 'aplicada' as const } : s,
        ),
      }
    },
    [documentId, lawyerId, officeId, onTextChange],
  )

  const avaliar = useCallback(
    async (m: ModoAvaliacao = modo) => {
      if ((!text.trim() && !documentId) || avaliandoRef.current) return
      avaliandoRef.current = true
      setLoading(true)
      setErro(null)
      setErroHttp(null)
      setCorrecoesAuto([])
      setTextoAntesAuto(null)

      const body = {
        textoPeticao: text || undefined,
        documentId,
        agentType,
        dadosCaso: dadosCaso || {},
        anexosTexto: anexosTexto || undefined,
        modo: m,
        salvar: Boolean(documentId),
      }

      async function umaTentativa(signal: AbortSignal) {
        const res = await fetch('/api/peticao-avaliar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal,
        })
        const ct = res.headers.get('content-type') || ''
        if (!ct.includes('application/json')) {
          const err = new Error('Não consegui avaliar agora') as Error & {
            http?: number
            retryable?: boolean
          }
          err.http = res.status || undefined
          err.retryable = [502, 503, 504].includes(res.status)
          throw err
        }
        const data = (await res.json()) as {
          avaliacao?: AvaliacaoPeca
          comparacao?: string | null
          erro?: string
          error?: string
          codigo?: string
        }
        if (!res.ok || !data.avaliacao) {
          const err = new Error(
            data.erro ||
              data.error ||
              (res.status === 504
                ? 'A avaliação demorou demais. Tentar de novo'
                : 'Não consegui avaliar agora'),
          ) as Error & { http?: number; retryable?: boolean }
          err.http = res.status || undefined
          err.retryable = [502, 503, 504].includes(res.status)
          throw err
        }
        return data
      }

      try {
        let data: {
          avaliacao?: AvaliacaoPeca
          comparacao?: string | null
        } | null = null
        let lastErr: (Error & { http?: number; retryable?: boolean }) | null = null

        for (let attempt = 0; attempt < 2; attempt++) {
          const controller = new AbortController()
          const timer = setTimeout(() => controller.abort(), TIMEOUT_CLIENTE_MS)
          try {
            data = await umaTentativa(controller.signal)
            lastErr = null
            break
          } catch (e: unknown) {
            const err = e as Error & { http?: number; retryable?: boolean; name?: string }
            if (err.name === 'AbortError') {
              lastErr = Object.assign(new Error('A avaliação demorou demais. Tentar de novo'), {
                http: 504,
                retryable: true,
              })
            } else {
              lastErr = err
            }
            if (!lastErr.retryable || attempt === 1) break
          } finally {
            clearTimeout(timer)
          }
        }

        if (!data?.avaliacao) {
          setErro(lastErr?.message || 'A avaliação demorou demais. Tentar de novo')
          setErroHttp(lastErr?.http ?? null)
          return
        }

        let aval = data.avaliacao
        aval = await aplicarCorrecoesForma(aval, text)
        setAvaliacao(aval)
        setComparacao(data.comparacao || null)
        setModo(m)
        void carregarHistorico()
      } catch {
        setErro('A avaliação demorou demais. Tentar de novo')
        setErroHttp(null)
      } finally {
        setLoading(false)
        avaliandoRef.current = false
      }
    },
    [
      text,
      documentId,
      agentType,
      dadosCaso,
      anexosTexto,
      modo,
      carregarHistorico,
      aplicarCorrecoesForma,
    ],
  )

  useEffect(() => {
    if (autoStart && podeAvaliar && !avaliacao && !loading) {
      void avaliar(modoInicial)
    }
    // só na montagem / autoStart
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart])

  function desfazerCorrecoesAuto() {
    if (!textoAntesAuto) return
    onTextChange(textoAntesAuto)
    if (documentId) {
      void supabaseBrowser
        .from('documents')
        .update({ content: textoAntesAuto })
        .eq('id', documentId)
    }
    if (avaliacao) {
      const ids = new Set(correcoesAuto.map((c) => c.id))
      setAvaliacao({
        ...avaliacao,
        sugestoes: avaliacao.sugestoes.map((s) =>
          ids.has(s.id) ? { ...s, status: 'pendente' } : s,
        ),
      })
    }
    setCorrecoesAuto([])
    setTextoAntesAuto(null)
  }

  async function feedback(sug: SugestaoMelhoria, acao: 'aplicada' | 'ignorada') {
    if (!avaliacao) return

    if (acao === 'aplicada') {
      let base = text
      if ((!base || !sug.atual || !base.includes(sug.atual)) && documentId) {
        const { data } = await supabaseBrowser
          .from('documents')
          .select('content')
          .eq('id', documentId)
          .maybeSingle()
        base = String(data?.content || '')
      }
      if (!sug.atual || !base.includes(sug.atual)) {
        setErro('Trecho atual não encontrado no texto — edite manualmente ou peça nova avaliação.')
        return
      }
      const novo = base.replace(sug.atual, sug.proposto)
      onTextChange(novo)
      if (documentId) {
        await supabaseBrowser.from('documents').update({ content: novo }).eq('id', documentId)
      }
    }

    setAvaliacao({
      ...avaliacao,
      sugestoes: avaliacao.sugestoes.map((s) =>
        s.id === sug.id ? { ...s, status: acao } : s,
      ),
    })

    if (avaliacao.id && !String(avaliacao.id).startsWith('aval-')) {
      try {
        await fetch('/api/peticao-avaliar/feedback', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            avaliacaoId: avaliacao.id,
            sugestaoId: sug.id,
            acao,
            sugestao: sug,
            agentType,
          }),
        })
      } catch {
        /* feedback best-effort */
      }
    }
  }

  const sugestoesMerito =
    avaliacao?.sugestoes.filter((s) => s.categoria === 'merito') ?? []

  return (
    <div className="p-3 overflow-y-auto" style={{ minHeight: 420, maxHeight: '70vh' }}>
      <div className="flex flex-wrap gap-2 mb-3">
        {(
          [
            ['avaliar', 'Avaliar', Sparkles],
            ['juiz', 'Visão do juiz', Scale],
            ['inss', 'Visão do INSS', Shield],
          ] as const
        ).map(([id, label, Icon]) => {
          const active = modo === id && !!avaliacao
          return (
            <button
              key={id}
              type="button"
              disabled={loading || !podeAvaliar}
              onClick={() => void avaliar(id)}
              className="inline-flex items-center gap-1.5 px-4 rounded-lg text-[15px] font-bold disabled:opacity-50"
              style={{
                minHeight: 44,
                background: active ? '#D4AF37' : 'rgba(212,175,55,0.12)',
                color: active ? '#000' : '#D4AF37',
              }}
            >
              <Icon size={18} />
              {label}
            </button>
          )
        })}
      </div>

      {comparacao && (
        <p className="text-[11px] mb-2 font-medium" style={{ color: '#D4AF37' }}>
          {comparacao}
        </p>
      )}

      {historico.length > 0 && (
        <p className="text-[10px] mb-3" style={{ color: muted }}>
          Histórico: {historico.slice(0, 5).map((h) => fmtNota(h.notaGeral)).join(' → ')}
          {historico.length > 5 ? '…' : ''}
        </p>
      )}

      {loading && (
        <div className="py-8">
          <StatusAnimado
            ativo
            variante="bloco"
            etapas={ETAPAS_AVALIACAO_PECA}
          />
        </div>
      )}

      {erro && !loading && (
        <div className="mb-3 space-y-2">
          <p className="text-[13px]" style={{ color: '#F87171' }}>
            {erro}
          </p>
          {erroHttp != null && erroHttp !== 504 && (
            <p className="text-[10px]" style={{ color: muted }}>
              Código HTTP {erroHttp}
            </p>
          )}
          <button
            type="button"
            onClick={() => void avaliar(modo)}
            className="inline-flex items-center px-4 rounded-lg text-[15px] font-bold"
            style={{ minHeight: 44, background: '#D4AF37', color: '#000' }}
          >
            Tentar de novo
          </button>
        </div>
      )}

      {!loading && !avaliacao && !erro && (
        <div className="py-8 text-center">
          <Scale size={22} className="mx-auto mb-2" style={{ color: '#D4AF37' }} />
          <p className="text-xs" style={{ color: muted }}>
            Avalie a peça. Correções de forma (ortografia, concordância, dados
            inconsistentes) são aplicadas automaticamente; mudanças de mérito
            ficam como sugestão.
          </p>
        </div>
      )}

      {avaliacao && !loading && (
        <div className="space-y-4">
          {correcoesAuto.length > 0 && (
            <div
              className="rounded-xl p-3"
              style={{
                background: 'rgba(34,197,94,0.08)',
                border: '1px solid rgba(34,197,94,0.3)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[13px] font-semibold" style={{ color: isLight ? '#166534' : '#86efac' }}>
                  {correcoesAuto.length} correç{correcoesAuto.length === 1 ? 'ão' : 'ões'} aplicada
                  {correcoesAuto.length === 1 ? '' : 's'} automaticamente
                </p>
                <button
                  type="button"
                  onClick={desfazerCorrecoesAuto}
                  className="text-[12px] font-medium px-2 py-1 rounded-md"
                  style={{ border: '1px solid rgba(255,255,255,0.15)', color: muted }}
                >
                  Desfazer tudo
                </button>
              </div>
              <button
                type="button"
                onClick={() => setListaAberta((v) => !v)}
                className="mt-2 inline-flex items-center gap-1 text-[12px]"
                style={{ color: muted }}
              >
                {listaAberta ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                {listaAberta ? 'Ocultar lista' : 'Ver antes → depois'}
              </button>
              {listaAberta && (
                <ul className="mt-2 space-y-2">
                  {correcoesAuto.map((c) => (
                    <li
                      key={c.id}
                      className="rounded-lg overflow-hidden text-[11px]"
                      style={{ border: `1px solid ${border}` }}
                    >
                      <div
                        className="px-2 py-1 font-bold"
                        style={{ background: cardBg, color: '#D4AF37' }}
                      >
                        {c.titulo}
                      </div>
                      <div
                        className="px-2 py-1.5 font-mono whitespace-pre-wrap"
                        style={{
                          background: isLight ? 'rgba(239,68,68,0.06)' : 'rgba(239,68,68,0.08)',
                          color: isLight ? '#991b1b' : '#fca5a5',
                        }}
                      >
                        <div className="opacity-60 mb-0.5">Antes</div>
                        {c.atual}
                      </div>
                      <div
                        className="px-2 py-1.5 font-mono whitespace-pre-wrap"
                        style={{
                          background: isLight ? 'rgba(34,197,94,0.06)' : 'rgba(34,197,94,0.08)',
                          color: isLight ? '#166534' : '#86efac',
                        }}
                      >
                        <div className="opacity-60 mb-0.5">Depois</div>
                        {c.proposto}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {avaliacao.modo === 'juiz' && (
            <div
              className="rounded-lg px-3 py-2 text-[11px] font-semibold"
              style={{
                background: 'rgba(234,179,8,0.12)',
                border: '1px solid rgba(234,179,8,0.35)',
                color: isLight ? '#854d0e' : '#fde68a',
              }}
            >
              Simulação para apoio. Não é previsão de resultado.
            </div>
          )}

          <div
            className="rounded-xl p-3"
            style={{ background: cardBg, border: `1px solid ${border}` }}
          >
            <div className="flex items-end gap-3 flex-wrap">
              <div>
                <div className="text-[10px] uppercase tracking-wide" style={{ color: muted }}>
                  Nota geral
                </div>
                <div className="text-3xl font-bold" style={{ color: '#D4AF37' }}>
                  {fmtNota(avaliacao.notaGeral)}
                  <span className="text-sm font-medium" style={{ color: muted }}>
                    /10
                  </span>
                </div>
              </div>
              <div className="pb-1">
                <span
                  className="text-[11px] font-bold px-2 py-0.5 rounded"
                  style={{
                    color: corForca(avaliacao.forcaGeral),
                    background: `${corForca(avaliacao.forcaGeral)}22`,
                  }}
                >
                  Caso {avaliacao.forcaGeral}
                </span>
                {avaliacao.justificativaForca && (
                  <p className="text-[10px] mt-1 max-w-md" style={{ color: muted }}>
                    {avaliacao.justificativaForca}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3">
              {avaliacao.criterios.map((c) => (
                <div key={c.id} className="text-[11px]">
                  <div className="flex justify-between gap-2">
                    <span style={{ color: isLight ? '#333' : '#ccc' }}>{c.label}</span>
                    <strong style={{ color: '#D4AF37' }}>{fmtNota(c.nota)}</strong>
                  </div>
                  {c.comentario && (
                    <p className="text-[10px] mt-0.5" style={{ color: muted }}>
                      {c.comentario}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>

          <Secao title="Pontos fortes" isLight={isLight}>
            {avaliacao.pontosFortes.length === 0 && (
              <p className="text-[11px]" style={{ color: muted }}>
                Nenhum destacado.
              </p>
            )}
            {avaliacao.pontosFortes.map((p) => (
              <Ponto key={p.id} texto={p.texto} trecho={p.trechoCitado} isLight={isLight} tom="forte" />
            ))}
          </Secao>

          <Secao title="Pontos fracos" isLight={isLight}>
            {avaliacao.pontosFracos.length === 0 && (
              <p className="text-[11px]" style={{ color: muted }}>
                Nenhum destacado.
              </p>
            )}
            {avaliacao.pontosFracos.map((p) => (
              <Ponto key={p.id} texto={p.texto} trecho={p.trechoCitado} isLight={isLight} tom="fraco" />
            ))}
          </Secao>

          <Secao title="Riscos (indeferimento / emenda)" isLight={isLight}>
            {avaliacao.riscos.map((r) => (
              <div
                key={r.id}
                className="mb-2 rounded-lg p-2 text-[11px]"
                style={{ background: cardBg, border: `1px solid ${border}` }}
              >
                <div className="flex gap-2 items-center mb-1">
                  <span
                    className="text-[10px] font-bold uppercase"
                    style={{ color: r.tipo === 'emenda' ? '#EAB308' : '#F87171' }}
                  >
                    {r.tipo}
                  </span>
                  <span className="text-[10px]" style={{ color: corForca(r.forca) }}>
                    risco {r.forca}
                  </span>
                </div>
                <p>{r.motivo}</p>
                {r.comoEvitar && (
                  <p className="mt-1" style={{ color: muted }}>
                    Como evitar: {r.comoEvitar}
                  </p>
                )}
              </div>
            ))}
          </Secao>

          <Secao title="Documentos que faltam" isLight={isLight}>
            {avaliacao.documentosFaltantes.length === 0 ? (
              <p className="text-[11px]" style={{ color: muted }}>
                Nenhum adicional identificado.
              </p>
            ) : (
              <ul className="space-y-1 text-[11px]">
                {avaliacao.documentosFaltantes.map((d) => (
                  <li key={d.id}>
                    <strong>{d.documento}</strong>
                    {d.paraComprovar ? (
                      <span style={{ color: muted }}> — para comprovar: {d.paraComprovar}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Secao>

          {avaliacao.visaoJuiz && (
            <Secao title="Visão do juiz (JEF)" isLight={isLight}>
              <ListaRotulo titulo="Deferiria" itens={avaliacao.visaoJuiz.deferiria} cor="#22C55E" />
              <ListaRotulo titulo="Indeferiria" itens={avaliacao.visaoJuiz.indeferiria} cor="#F87171" />
              <ListaRotulo
                titulo="Mandaria emendar"
                itens={avaliacao.visaoJuiz.mandariaEmendar}
                cor="#EAB308"
              />
              {avaliacao.visaoJuiz.fundamentacao && (
                <p className="text-[11px] mt-2 whitespace-pre-wrap" style={{ color: muted }}>
                  {avaliacao.visaoJuiz.fundamentacao}
                </p>
              )}
            </Secao>
          )}

          {avaliacao.visaoInss && (
            <Secao title="Visão do INSS / procurador" isLight={isLight}>
              {avaliacao.visaoInss.argumentosDefesa.map((a, i) => (
                <div
                  key={i}
                  className="mb-2 rounded-lg p-2 text-[11px]"
                  style={{ background: cardBg, border: `1px solid ${border}` }}
                >
                  <p>
                    <strong>Defesa:</strong> {a.argumento}
                  </p>
                  {a.comoRebater && (
                    <p className="mt-1" style={{ color: muted }}>
                      <strong>Rebater:</strong> {a.comoRebater}
                    </p>
                  )}
                </div>
              ))}
            </Secao>
          )}

          <Secao title="Sugestões de mérito" isLight={isLight}>
            <p className="text-[10px] mb-2" style={{ color: muted }}>
              Mudanças de estratégia (tese, pedido, jurisprudência) — só com o seu [Aplicar].
            </p>
            {sugestoesMerito.length === 0 && (
              <p className="text-[11px]" style={{ color: muted }}>
                Sem sugestões de mérito nesta rodada.
              </p>
            )}
            {sugestoesMerito.map((sug) => (
              <div
                key={sug.id}
                className="mb-2 rounded-lg overflow-hidden"
                style={{ border: '1px solid rgba(212,175,55,0.25)' }}
              >
                <div
                  className="px-2 py-1 text-[10px] font-bold"
                  style={{ background: 'rgba(212,175,55,0.1)', color: '#D4AF37' }}
                >
                  {sug.titulo}
                  {sug.status === 'aplicada' ? ' · aplicada' : ''}
                  {sug.status === 'ignorada' ? ' · ignorada' : ''}
                </div>
                {sug.atual && (
                  <div
                    className="px-2 py-1.5 text-[10px] font-mono whitespace-pre-wrap"
                    style={{
                      background: isLight ? 'rgba(239,68,68,0.06)' : 'rgba(239,68,68,0.08)',
                      color: isLight ? '#991b1b' : '#fca5a5',
                    }}
                  >
                    <div className="opacity-60 mb-0.5">Atual</div>
                    {sug.atual}
                  </div>
                )}
                <div
                  className="px-2 py-1.5 text-[10px] font-mono whitespace-pre-wrap"
                  style={{
                    background: isLight ? 'rgba(34,197,94,0.06)' : 'rgba(34,197,94,0.08)',
                    color: isLight ? '#166534' : '#86efac',
                  }}
                >
                  <div className="opacity-60 mb-0.5">Proposto</div>
                  {sug.proposto}
                </div>
                {sug.status === 'pendente' && (
                  <div className="flex gap-1.5 px-2 py-1.5">
                    <button
                      type="button"
                      onClick={() => void feedback(sug, 'aplicada')}
                      className="flex-1 py-2 rounded-md text-[13px] font-bold"
                      style={{ minHeight: 40, background: '#D4AF37', color: '#000' }}
                    >
                      Aplicar
                    </button>
                    <button
                      type="button"
                      onClick={() => void feedback(sug, 'ignorada')}
                      className="flex-1 py-2 rounded-md text-[13px]"
                      style={{
                        minHeight: 40,
                        border: '1px solid rgba(255,255,255,0.15)',
                        color: '#888',
                      }}
                    >
                      Ignorar
                    </button>
                  </div>
                )}
              </div>
            ))}
          </Secao>
        </div>
      )}
    </div>
  )
}

function Secao({
  title,
  children,
  isLight,
}: {
  title: string
  children: React.ReactNode
  isLight: boolean
}) {
  return (
    <section>
      <h3
        className="text-[11px] font-bold uppercase tracking-wide mb-1.5"
        style={{ color: isLight ? '#444' : '#aaa' }}
      >
        {title}
      </h3>
      {children}
    </section>
  )
}

function Ponto({
  texto,
  trecho,
  isLight,
  tom,
}: {
  texto: string
  trecho: string
  isLight: boolean
  tom: 'forte' | 'fraco'
}) {
  return (
    <div className="mb-2 text-[11px]">
      <p style={{ color: isLight ? '#222' : '#ddd' }}>{texto}</p>
      {trecho && (
        <blockquote
          className="mt-1 pl-2 text-[10px] italic border-l-2"
          style={{
            borderColor: tom === 'forte' ? 'rgba(34,197,94,0.5)' : 'rgba(248,113,113,0.5)',
            color: isLight ? '#666' : '#999',
          }}
        >
          “{trecho}”
        </blockquote>
      )}
    </div>
  )
}

function ListaRotulo({
  titulo,
  itens,
  cor,
}: {
  titulo: string
  itens: string[]
  cor: string
}) {
  if (!itens.length) return null
  return (
    <div className="mb-2">
      <div className="text-[10px] font-bold mb-0.5" style={{ color: cor }}>
        {titulo}
      </div>
      <ul className="list-disc ml-4 text-[11px] space-y-0.5">
        {itens.map((x, i) => (
          <li key={i}>{x}</li>
        ))}
      </ul>
    </div>
  )
}
