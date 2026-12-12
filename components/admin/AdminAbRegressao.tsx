'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  FlaskConical,
  Loader2,
  Play,
  Download,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import {
  CRITERIOS_AB,
  CRITERIO_LABELS,
  type CriterioAb,
  type NotasAb,
  notasVazias,
} from '@/lib/admin/ab-cego'

type Props = { isLight?: boolean }

type CasoDisp = { codigo: string; rotulo: string }

type AvaliacaoCega = {
  id: string
  casoCodigo: string | null
  casoRotulo: string | null
  textoVersao1: string
  textoVersao2: string
  notasVersao1: NotasAb | null
  notasVersao2: NotasAb | null
  comentario: string | null
  avaliadoEm: string | null
  revelacao: { versao1: string; versao2: string } | null
}

type Relatorio = {
  totalAvaliadas: number
  sonnet: {
    mediaPorCriterio: Record<CriterioAb, number>
    mediaGeral: number
    custoMedio: number | null
    tempoMedioMs: number | null
    n: number
  }
  hibrido: {
    mediaPorCriterio: Record<CriterioAb, number>
    mediaGeral: number
    custoMedio: number | null
    tempoMedioMs: number | null
    n: number
  }
  criterioAceiteOk: boolean
  mensagemAceite: string
  criteriosAbaixo: CriterioAb[]
}

type CasoReg = {
  codigo: string
  titulo: string
  ativo: boolean
  validado_por_fernando: boolean
  notas: string | null
  temEntrada: boolean
  esperadoResumo: {
    teses: number
    base_legal: number
    pedidos: number
    numeros: number
  }
}

type ResultadoReg = {
  codigo: string
  titulo: string
  ok: boolean
  acertos: number
  total: number
  taxa: number
  erroGeracao?: string
  checks?: { tipo: string; esperado: string; ok: boolean }[]
}

export function AdminAbRegressao({ isLight = false }: Props) {
  const [sub, setSub] = useState<'ab' | 'regressao'>('ab')
  const muted = isLight ? '#5E5E5E' : '#888'
  const texto = isLight ? '#1E1E1E' : '#fff'

  // ——— A/B ———
  const [casosDisp, setCasosDisp] = useState<CasoDisp[]>([])
  const [sessaoId, setSessaoId] = useState<string | null>(null)
  const [avaliacoes, setAvaliacoes] = useState<AvaliacaoCega[]>([])
  const [relatorio, setRelatorio] = useState<Relatorio | null>(null)
  const [idx, setIdx] = useState(0)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [notas1, setNotas1] = useState<NotasAb>(notasVazias())
  const [notas2, setNotas2] = useState<NotasAb>(notasVazias())
  const [comentario, setComentario] = useState('')
  const [gerandoCodigo, setGerandoCodigo] = useState<string | null>(null)
  const [progressoGen, setProgressoGen] = useState('')

  // ——— Regressão ———
  const [casosReg, setCasosReg] = useState<CasoReg[]>([])
  const [prontos, setProntos] = useState<string[]>([])
  const [modoReg, setModoReg] = useState<'sonnet' | 'hibrido'>('hibrido')
  const [resultadosReg, setResultadosReg] = useState<ResultadoReg[]>([])
  const [resumoReg, setResumoReg] = useState<{
    taxa_acerto: number
    passou: boolean
    mensagem: string
    casos_ok: number
    total_casos: number
  } | null>(null)
  const [gate, setGate] = useState<{
    pode_ativar?: boolean
    mensagem?: string | null
    ab_aceite_ok?: boolean
    regressao_ok?: boolean
  } | null>(null)
  const [taxaMinima, setTaxaMinima] = useState(0.9)

  const carregarAbMeta = useCallback(async () => {
    const res = await fetch('/api/admin/ab-cego')
    const data = await res.json()
    if (res.ok) setCasosDisp(data.casosDisponiveis || [])
  }, [])

  const carregarSessao = useCallback(async (id: string) => {
    const res = await fetch(`/api/admin/ab-cego?sessaoId=${id}`)
    const data = await res.json()
    if (!res.ok) {
      setMsg(data.error || 'Erro ao carregar sessão')
      return
    }
    setAvaliacoes(data.avaliacoes || [])
    setRelatorio(data.relatorio || null)
  }, [])

  const carregarReg = useCallback(async () => {
    const res = await fetch('/api/admin/regressao')
    const data = await res.json()
    if (res.ok) {
      setCasosReg(data.casos || [])
      setProntos(data.prontosParaRodar || [])
      setTaxaMinima(data.taxaMinima ?? 0.9)
      setGate(data.gate || null)
    }
  }, [])

  useEffect(() => {
    void carregarAbMeta()
    void carregarReg()
  }, [carregarAbMeta, carregarReg])

  useEffect(() => {
    const a = avaliacoes[idx]
    if (a?.notasVersao1) setNotas1(a.notasVersao1)
    else setNotas1(notasVazias())
    if (a?.notasVersao2) setNotas2(a.notasVersao2)
    else setNotas2(notasVazias())
    setComentario(a?.comentario || '')
  }, [idx, avaliacoes])

  async function iniciarSessao() {
    setBusy(true)
    setMsg('')
    try {
      const res = await fetch('/api/admin/ab-cego', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          acao: 'iniciar',
          casosCodigos: casosDisp.map((c) => c.codigo),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setMsg(data.error || 'Falha ao iniciar')
        return
      }
      setSessaoId(data.sessao.id)
      setAvaliacoes([])
      setRelatorio(null)
      setIdx(0)
      // Gera os 10 casos um a um
      const casos = data.casos as {
        codigo: string
        rotulo: string
        formData: Record<string, unknown>
      }[]
      for (let i = 0; i < casos.length; i++) {
        const c = casos[i]!
        setGerandoCodigo(c.codigo)
        setProgressoGen(`Gerando ${i + 1}/${casos.length}: ${c.rotulo}`)
        const r = await fetch('/api/peticao-comparar-ab', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessaoId: data.sessao.id,
            casoCodigo: c.codigo,
            casoRotulo: c.rotulo,
            formData: c.formData,
          }),
        })
        const j = await r.json()
        if (!r.ok) {
          setMsg(`Erro em ${c.codigo}: ${j.error || 'falha'}`)
          break
        }
      }
      await carregarSessao(data.sessao.id)
      setProgressoGen('')
      setGerandoCodigo(null)
      setMsg('Sessão pronta — avalie Versão 1 e Versão 2 (às cegas).')
    } finally {
      setBusy(false)
      setGerandoCodigo(null)
      setProgressoGen('')
    }
  }

  async function salvarNotas() {
    const a = avaliacoes[idx]
    if (!a) return
    setBusy(true)
    try {
      const res = await fetch('/api/peticao-comparar-ab', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          avaliacaoId: a.id,
          notasVersao1: notas1,
          notasVersao2: notas2,
          comentario,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setMsg(data.error || 'Erro ao salvar')
        return
      }
      if (sessaoId) await carregarSessao(sessaoId)
      setMsg('Notas salvas.')
      if (idx < avaliacoes.length - 1) setIdx(idx + 1)
    } finally {
      setBusy(false)
    }
  }

  async function concluirSessao() {
    if (!sessaoId) return
    setBusy(true)
    try {
      const res = await fetch('/api/admin/ab-cego', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ acao: 'concluir', sessaoId }),
      })
      const data = await res.json()
      if (!res.ok) {
        setMsg(data.error || 'Erro ao concluir')
        return
      }
      setRelatorio(data.relatorio)
      setGate(data.gate)
      setMsg(data.ativar || data.relatorio?.mensagemAceite || '')
      await carregarSessao(sessaoId)
    } finally {
      setBusy(false)
    }
  }

  function exportarDocx(avaliacaoId: string, versao: '1' | '2') {
    window.open(
      `/api/peticao-comparar-ab?avaliacaoId=${avaliacaoId}&versao=${versao}`,
      '_blank',
    )
  }

  async function rodarRegressao() {
    setBusy(true)
    setResultadosReg([])
    setResumoReg(null)
    setMsg('')
    const collected: ResultadoReg[] = []
    try {
      for (let i = 0; i < prontos.length; i++) {
        const codigo = prontos[i]!
        setProgressoGen(`Regressão ${i + 1}/${prontos.length}: ${codigo}`)
        const res = await fetch('/api/admin/regressao', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            acao: 'rodar_caso',
            codigo,
            modo: modoReg,
          }),
        })
        const data = await res.json()
        if (data.resultado) {
          collected.push(data.resultado)
          setResultadosReg([...collected])
        } else {
          collected.push({
            codigo,
            titulo: codigo,
            ok: false,
            acertos: 0,
            total: 0,
            taxa: 0,
            erroGeracao: data.error || 'falha',
          })
          setResultadosReg([...collected])
        }
      }
      const fin = await fetch('/api/admin/regressao', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          acao: 'finalizar',
          modo: modoReg,
          triggerMotivo: 'botao_admin',
          resultados: collected,
        }),
      })
      const finData = await fin.json()
      if (fin.ok) {
        setResumoReg(finData.resumo)
        setGate(finData.gate)
        setMsg(finData.ativar || finData.resumo?.mensagem || '')
      } else {
        setMsg(finData.error || 'Erro ao finalizar')
      }
      await carregarReg()
    } finally {
      setBusy(false)
      setProgressoGen('')
    }
  }

  const atual = avaliacoes[idx]

  function NotaInputs({
    value,
    onChange,
    label,
  }: {
    value: NotasAb
    onChange: (n: NotasAb) => void
    label: string
  }) {
    return (
      <div>
        <div className="text-xs font-bold mb-2" style={{ color: texto }}>
          {label}
        </div>
        <div className="space-y-2">
          {CRITERIOS_AB.map((c) => (
            <label
              key={c}
              className="flex items-center justify-between gap-2 text-xs"
              style={{ color: muted }}
            >
              <span>{CRITERIO_LABELS[c]}</span>
              <input
                type="number"
                min={0}
                max={10}
                step={0.5}
                value={value[c]}
                onChange={(e) =>
                  onChange({
                    ...value,
                    [c]: Math.min(10, Math.max(0, Number(e.target.value) || 0)),
                  })
                }
                className="input-glass w-16 px-2 py-1 text-sm text-center"
              />
            </label>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <h2 className="font-bold text-lg" style={{ color: texto }}>
          Qualidade — A/B às cegas &amp; Regressão
        </h2>
        <div className="flex gap-2">
          <button
            type="button"
            className="text-xs px-3 py-1.5 rounded-xl font-bold"
            style={{
              background:
                sub === 'ab' ? 'rgba(212,175,55,0.2)' : 'rgba(255,255,255,0.06)',
              color: sub === 'ab' ? '#D4AF37' : muted,
            }}
            onClick={() => setSub('ab')}
          >
            <FlaskConical size={12} className="inline mr-1" />
            Teste A/B
          </button>
          <button
            type="button"
            className="text-xs px-3 py-1.5 rounded-xl font-bold"
            style={{
              background:
                sub === 'regressao'
                  ? 'rgba(212,175,55,0.2)'
                  : 'rgba(255,255,255,0.06)',
              color: sub === 'regressao' ? '#D4AF37' : muted,
            }}
            onClick={() => setSub('regressao')}
          >
            Regressão
          </button>
        </div>
      </div>

      {gate && (
        <GlassCard
          intensity={0.4}
          style={{
            padding: 14,
            marginBottom: 16,
            border: gate.pode_ativar
              ? '1px solid rgba(34,197,94,0.35)'
              : '1px solid rgba(245,158,11,0.35)',
          }}
        >
          <div className="text-xs" style={{ color: texto }}>
            Gate de ativação híbrida:{' '}
            <strong>
              {gate.pode_ativar ? 'liberado' : 'bloqueado — não ativar'}
            </strong>
          </div>
          <div className="text-[10px] mt-1" style={{ color: muted }}>
            A/B {gate.ab_aceite_ok ? 'OK' : 'pendente'} · Regressão{' '}
            {gate.regressao_ok ? 'OK' : 'pendente'}
            {gate.mensagem ? ` — ${gate.mensagem}` : ''}
          </div>
        </GlassCard>
      )}

      {msg && (
        <p className="text-xs mb-3" style={{ color: '#D4AF37' }}>
          {msg}
        </p>
      )}
      {progressoGen && (
        <p className="text-xs mb-3 flex items-center gap-2" style={{ color: muted }}>
          <Loader2 size={14} className="animate-spin" />
          {progressoGen}
        </p>
      )}

      {sub === 'ab' && (
        <>
          <GlassCard intensity={0.3} style={{ padding: 20, marginBottom: 16 }}>
            <p className="text-sm mb-3" style={{ color: muted }}>
              Gera 10 casos anonimizados nos modos Sonnet e Híbrido, mostra como
              Versão 1 / Versão 2 em ordem aleatória. Critério de aceite: Híbrido
              ≥ Sonnet em todos os critérios.
            </p>
            <button
              type="button"
              className="btn-gold px-4 py-2 rounded-xl text-xs font-bold"
              disabled={busy}
              onClick={() => void iniciarSessao()}
            >
              {busy && gerandoCodigo ? (
                <>
                  <Loader2 size={14} className="inline animate-spin mr-1" />
                  Gerando…
                </>
              ) : (
                <>
                  <Play size={14} className="inline mr-1" />
                  Iniciar sessão A/B (10 casos)
                </>
              )}
            </button>
          </GlassCard>

          {avaliacoes.length > 0 && atual && (
            <>
              <div className="flex items-center justify-between mb-3 gap-2 flex-wrap">
                <div className="text-sm font-bold" style={{ color: texto }}>
                  Caso {idx + 1}/{avaliacoes.length}
                  {atual.casoRotulo ? ` — ${atual.casoRotulo}` : ''}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="text-xs px-2 py-1 rounded-lg"
                    style={{ color: muted, background: 'rgba(255,255,255,0.06)' }}
                    disabled={idx === 0}
                    onClick={() => setIdx((i) => Math.max(0, i - 1))}
                  >
                    Anterior
                  </button>
                  <button
                    type="button"
                    className="text-xs px-2 py-1 rounded-lg"
                    style={{ color: muted, background: 'rgba(255,255,255,0.06)' }}
                    disabled={idx >= avaliacoes.length - 1}
                    onClick={() =>
                      setIdx((i) => Math.min(avaliacoes.length - 1, i + 1))
                    }
                  >
                    Próximo
                  </button>
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-4 mb-4">
                {(['1', '2'] as const).map((v) => (
                  <GlassCard key={v} intensity={0.3} style={{ padding: 16 }}>
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="text-sm font-bold" style={{ color: texto }}>
                        Versão {v}
                        {atual.revelacao
                          ? ` (${atual.revelacao[v === '1' ? 'versao1' : 'versao2']})`
                          : ''}
                      </h3>
                      <button
                        type="button"
                        className="text-[10px] px-2 py-1 rounded-lg font-bold"
                        style={{
                          background: 'rgba(212,175,55,0.15)',
                          color: '#D4AF37',
                        }}
                        onClick={() => exportarDocx(atual.id, v)}
                      >
                        <Download size={12} className="inline mr-1" />
                        .docx
                      </button>
                    </div>
                    <div
                      className="text-[11px] max-h-72 overflow-y-auto whitespace-pre-wrap leading-relaxed"
                      style={{ color: muted }}
                    >
                      {(v === '1' ? atual.textoVersao1 : atual.textoVersao2).slice(
                        0,
                        6000,
                      )}
                      {(v === '1' ? atual.textoVersao1 : atual.textoVersao2)
                        .length > 6000
                        ? '…'
                        : ''}
                    </div>
                  </GlassCard>
                ))}
              </div>

              <GlassCard intensity={0.3} style={{ padding: 16, marginBottom: 16 }}>
                <div className="grid md:grid-cols-2 gap-6 mb-4">
                  <NotaInputs
                    label="Notas — Versão 1 (0 a 10)"
                    value={notas1}
                    onChange={setNotas1}
                  />
                  <NotaInputs
                    label="Notas — Versão 2 (0 a 10)"
                    value={notas2}
                    onChange={setNotas2}
                  />
                </div>
                <label className="block text-xs mb-1" style={{ color: muted }}>
                  Comentário
                </label>
                <textarea
                  className="input-glass w-full px-3 py-2 text-sm mb-3"
                  rows={2}
                  value={comentario}
                  onChange={(e) => setComentario(e.target.value)}
                />
                <div className="flex gap-2 flex-wrap">
                  <button
                    type="button"
                    className="btn-gold px-4 py-2 rounded-xl text-xs font-bold"
                    disabled={busy}
                    onClick={() => void salvarNotas()}
                  >
                    Salvar notas
                  </button>
                  <button
                    type="button"
                    className="text-xs px-4 py-2 rounded-xl font-bold"
                    style={{
                      background: 'rgba(255,255,255,0.08)',
                      color: texto,
                    }}
                    disabled={busy}
                    onClick={() => void concluirSessao()}
                  >
                    Concluir sessão e ver relatório
                  </button>
                </div>
              </GlassCard>
            </>
          )}

          {relatorio && (
            <GlassCard intensity={0.4} style={{ padding: 20 }}>
              <h3 className="font-bold text-sm mb-3" style={{ color: texto }}>
                Relatório A/B
              </h3>
              <div
                className="flex items-start gap-2 mb-4 text-sm"
                style={{
                  color: relatorio.criterioAceiteOk ? '#22C55E' : '#F59E0B',
                }}
              >
                {relatorio.criterioAceiteOk ? (
                  <CheckCircle2 size={18} />
                ) : (
                  <AlertTriangle size={18} />
                )}
                <span>{relatorio.mensagemAceite}</span>
              </div>
              <div className="grid md:grid-cols-2 gap-4">
                {([relatorio.sonnet, relatorio.hibrido] as const).map((m) => (
                  <div key={m === relatorio.sonnet ? 's' : 'h'}>
                    <div className="text-xs font-bold mb-2" style={{ color: texto }}>
                      {m === relatorio.sonnet ? 'Sonnet' : 'Híbrido'} · média{' '}
                      {m.mediaGeral.toFixed(2)}
                    </div>
                    {CRITERIOS_AB.map((c) => (
                      <div
                        key={c}
                        className="flex justify-between text-[11px] py-0.5"
                        style={{ color: muted }}
                      >
                        <span>{CRITERIO_LABELS[c]}</span>
                        <span style={{ color: texto }}>
                          {m.mediaPorCriterio[c].toFixed(2)}
                        </span>
                      </div>
                    ))}
                    <div className="text-[10px] mt-2" style={{ color: muted }}>
                      Custo médio R${' '}
                      {m.custoMedio != null ? m.custoMedio.toFixed(4) : '—'} ·
                      Tempo médio{' '}
                      {m.tempoMedioMs != null
                        ? `${Math.round(m.tempoMedioMs / 1000)}s`
                        : '—'}
                    </div>
                  </div>
                ))}
              </div>
            </GlassCard>
          )}
        </>
      )}

      {sub === 'regressao' && (
        <>
          <GlassCard intensity={0.3} style={{ padding: 20, marginBottom: 16 }}>
            <p className="text-sm mb-3" style={{ color: muted }}>
              ~30 casos-padrão. Exemplos REG-SM-001..003 estão marcados “a validar
              pelo Fernando”. Taxa mínima:{' '}
              {(taxaMinima * 100).toFixed(0)}%. Se cair → não ativar.
            </p>
            <div className="flex items-center gap-3 flex-wrap mb-3">
              <label className="text-xs" style={{ color: muted }}>
                Modo
                <select
                  className="input-glass ml-2 px-2 py-1 text-sm"
                  value={modoReg}
                  onChange={(e) =>
                    setModoReg(e.target.value as 'sonnet' | 'hibrido')
                  }
                >
                  <option value="hibrido">Híbrido</option>
                  <option value="sonnet">Sonnet</option>
                </select>
              </label>
              <button
                type="button"
                className="btn-gold px-4 py-2 rounded-xl text-xs font-bold"
                disabled={busy || prontos.length === 0}
                onClick={() => void rodarRegressao()}
              >
                {busy ? (
                  <>
                    <Loader2 size={14} className="inline animate-spin mr-1" />
                    Rodando…
                  </>
                ) : (
                  <>
                    <Play size={14} className="inline mr-1" />
                    Rodar regressão ({prontos.length} casos)
                  </>
                )}
              </button>
              <button
                type="button"
                className="text-xs px-3 py-2 rounded-xl"
                style={{ color: muted, background: 'rgba(255,255,255,0.06)' }}
                onClick={() => void carregarReg()}
              >
                <RefreshCw size={12} className="inline mr-1" />
                Atualizar
              </button>
            </div>
            {prontos.length === 0 && (
              <p className="text-[10px]" style={{ color: '#F59E0B' }}>
                Nenhum caso ativo com entrada/esperado. Aplique a migration e
                valide os exemplos com o Fernando.
              </p>
            )}
          </GlassCard>

          <GlassCard intensity={0.3} style={{ padding: 16, marginBottom: 16 }}>
            <h3 className="text-xs font-bold mb-2" style={{ color: muted }}>
              Casos ({casosReg.length})
            </h3>
            <div className="max-h-64 overflow-y-auto space-y-1">
              {casosReg.map((c) => (
                <div
                  key={c.codigo}
                  className="flex justify-between text-[11px] py-1 border-b border-white/5 gap-2"
                >
                  <span style={{ color: texto }}>
                    {c.codigo} — {c.titulo}
                    {!c.validado_por_fernando && c.temEntrada ? (
                      <span style={{ color: '#F59E0B' }}> · a validar</span>
                    ) : null}
                    {!c.temEntrada ? (
                      <span style={{ color: muted }}> · slot vazio</span>
                    ) : null}
                  </span>
                  <span style={{ color: muted }}>
                    {c.ativo && c.temEntrada ? 'ativo' : 'inativo'}
                  </span>
                </div>
              ))}
            </div>
          </GlassCard>

          {resumoReg && (
            <GlassCard
              intensity={0.4}
              style={{
                padding: 16,
                marginBottom: 16,
                border: resumoReg.passou
                  ? '1px solid rgba(34,197,94,0.35)'
                  : '1px solid rgba(239,68,68,0.35)',
              }}
            >
              <div className="flex items-center gap-2 text-sm" style={{ color: texto }}>
                {resumoReg.passou ? (
                  <CheckCircle2 size={18} color="#22C55E" />
                ) : (
                  <XCircle size={18} color="#EF4444" />
                )}
                {resumoReg.mensagem}
              </div>
              <div className="text-[11px] mt-1" style={{ color: muted }}>
                {resumoReg.casos_ok}/{resumoReg.total_casos} ·{' '}
                {(resumoReg.taxa_acerto * 100).toFixed(1)}%
              </div>
            </GlassCard>
          )}

          {resultadosReg.length > 0 && (
            <GlassCard intensity={0.3} style={{ padding: 16 }}>
              <h3 className="text-xs font-bold mb-2" style={{ color: muted }}>
                Detalhe do run
              </h3>
              {resultadosReg.map((r) => (
                <div
                  key={r.codigo}
                  className="text-[11px] py-1 flex justify-between gap-2"
                  style={{ color: muted }}
                >
                  <span>
                    {r.ok ? '✓' : '✗'} {r.codigo}
                    {r.erroGeracao ? ` — ${r.erroGeracao}` : ''}
                  </span>
                  <span style={{ color: texto }}>
                    {r.acertos}/{r.total} (
                    {(r.taxa * 100).toFixed(0)}%)
                  </span>
                </div>
              ))}
            </GlassCard>
          )}
        </>
      )}
    </div>
  )
}
