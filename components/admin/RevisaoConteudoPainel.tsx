'use client'

import { useMemo, useState } from 'react'
import { AlertTriangle, Check, Eye, Loader2, ShieldAlert } from 'lucide-react'
import type { GravidadeRevisao, PontoRevisao } from '@/lib/revisao-conteudo'
import { showToast } from '@/lib/ui/toast'

type Props = {
  texto: string
  versaoId?: string | null
  campos?: string[]
  isLight?: boolean
  onCorrigir?: (ponto: PontoRevisao) => void
  onPublicado?: () => void
  /** Diff simples com versão anterior (texto). */
  textoAnterior?: string | null
}

const ORDEM: GravidadeRevisao[] = ['erro', 'atencao', 'sugestao']

export function RevisaoConteudoPainel({
  texto,
  versaoId,
  campos,
  isLight,
  onCorrigir,
  onPublicado,
  textoAnterior,
}: Props) {
  const [loading, setLoading] = useState(false)
  const [publicando, setPublicando] = useState(false)
  const [revisaoId, setRevisaoId] = useState<string | null>(null)
  const [pontos, setPontos] = useState<PontoRevisao[]>([])
  const [errosAbertos, setErrosAbertos] = useState(0)
  const [bloqueioLgpd, setBloqueioLgpd] = useState(false)
  const [revisaoRodou, setRevisaoRodou] = useState(false)
  const [selecionado, setSelecionado] = useState<PontoRevisao | null>(null)
  const [ignorarId, setIgnorarId] = useState<string | null>(null)
  const [justificativa, setJustificativa] = useState('')
  const [confirmErros, setConfirmErros] = useState(false)
  const [ignorados, setIgnorados] = useState<Set<string>>(new Set())

  const muted = isLight ? '#5E5E5E' : '#888'
  const text = isLight ? '#1E1E1E' : '#fff'

  const agrupados = useMemo(() => {
    const map: Record<GravidadeRevisao, PontoRevisao[]> = {
      erro: [],
      atencao: [],
      sugestao: [],
    }
    for (const p of pontos) {
      if (ignorados.has(p.id)) continue
      map[p.gravidade]?.push(p)
    }
    return map
  }, [pontos, ignorados])

  async function rodar() {
    setLoading(true)
    try {
      const res = await fetch('/api/revisao-conteudo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          texto,
          versao_id: versaoId || undefined,
          campos,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'erro')
      setRevisaoId(json.revisao_id || null)
      setPontos(json.relatorio?.pontos || [])
      setErrosAbertos(json.relatorio?.errosAbertos || 0)
      setBloqueioLgpd(Boolean(json.relatorio?.bloqueioLgpd))
      setRevisaoRodou(true)
      setIgnorados(new Set())
      setSelecionado(null)
      showToast('Revisão concluída', 'ok')
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Falha na revisão', 'erro')
    } finally {
      setLoading(false)
    }
  }

  async function ignorar(ponto: PontoRevisao) {
    if (!revisaoId) {
      setIgnorados((s) => new Set(s).add(ponto.id))
      setIgnorarId(null)
      setJustificativa('')
      return
    }
    if (justificativa.trim().length < 3) {
      showToast('Informe a justificativa', 'erro')
      return
    }
    const res = await fetch('/api/revisao-conteudo/ignorar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        revisao_id: revisaoId,
        ponto_id: ponto.id,
        justificativa,
      }),
    })
    const json = await res.json()
    if (!res.ok) {
      showToast(json.error || 'Erro', 'erro')
      return
    }
    setIgnorados((s) => new Set(s).add(ponto.id))
    setErrosAbertos(json.erros_abertos ?? errosAbertos)
    setIgnorarId(null)
    setJustificativa('')
  }

  async function publicar() {
    if (!versaoId) {
      showToast('Sem versão para publicar', 'erro')
      return
    }
    if (bloqueioLgpd) {
      showToast('Bloqueado por LGPD', 'erro')
      return
    }
    const errosRestantes = agrupados.erro.length
    if (errosRestantes > 0 && !confirmErros) {
      showToast('Confirme publicação com erros abertos', 'erro')
      setConfirmErros(false)
      return
    }
    setPublicando(true)
    try {
      const res = await fetch('/api/revisao-conteudo/publicar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          versao_id: versaoId,
          confirmar_erros: errosRestantes > 0,
          forcar: errosRestantes > 0,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.message || json.error || 'erro')
      showToast('Publicado', 'ok')
      onPublicado?.()
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Falha ao publicar', 'erro')
    } finally {
      setPublicando(false)
    }
  }

  const highlight = selecionado?.trecho || ''

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={loading || !texto.trim()}
          onClick={() => void rodar()}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold"
          style={{ background: 'rgba(212,175,55,0.2)', color: '#D4AF37' }}
        >
          {loading ? <Loader2 size={14} className="animate-spin" /> : <Eye size={14} />}
          Rodar revisão
        </button>
        <button
          type="button"
          disabled={publicando || bloqueioLgpd || !revisaoRodou}
          onClick={() => void publicar()}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold disabled:opacity-40"
          style={{ background: 'rgba(34,197,94,0.2)', color: '#22C55E' }}
        >
          {publicando ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
          Publicar
        </button>
      </div>

      {bloqueioLgpd && (
        <div
          className="flex items-start gap-2 p-3 rounded-xl text-xs"
          style={{ background: 'rgba(239,68,68,0.12)', color: '#EF4444' }}
        >
          <ShieldAlert size={16} className="shrink-0 mt-0.5" />
          Publicação bloqueada: dados pessoais detectados (LGPD). Remova CPF/RG/nomes reais.
        </div>
      )}

      {agrupados.erro.length > 0 && (
        <label className="flex items-center gap-2 text-xs" style={{ color: muted }}>
          <input
            type="checkbox"
            checked={confirmErros}
            onChange={(e) => setConfirmErros(e.target.checked)}
          />
          Publicar mesmo assim (há {agrupados.erro.length} erro(s) aberto(s)) — registra quem/quando
        </label>
      )}

      {ORDEM.map((g) =>
        agrupados[g].length === 0 ? null : (
          <div key={g}>
            <h3
              className="text-[10px] font-bold tracking-wider uppercase mb-2"
              style={{
                color:
                  g === 'erro' ? '#EF4444' : g === 'atencao' ? '#F59E0B' : muted,
              }}
            >
              {g} ({agrupados[g].length})
            </h3>
            <ul className="space-y-2">
              {agrupados[g].map((p) => (
                <li
                  key={p.id}
                  className="p-3 rounded-xl text-xs cursor-pointer"
                  style={{
                    border:
                      selecionado?.id === p.id
                        ? '1px solid rgba(212,175,55,0.5)'
                        : isLight
                          ? '1px solid rgba(0,0,0,0.08)'
                          : '1px solid rgba(255,255,255,0.08)',
                    color: text,
                  }}
                  onClick={() => setSelecionado(p)}
                >
                  <div className="font-semibold flex items-center gap-2">
                    {g === 'erro' && <AlertTriangle size={12} color="#EF4444" />}
                    {p.titulo}
                    <span style={{ color: muted }}>({p.fonte})</span>
                  </div>
                  <p className="mt-1" style={{ color: muted }}>
                    {p.motivo}
                  </p>
                  {p.trecho && (
                    <pre
                      className="mt-2 p-2 rounded text-[11px] whitespace-pre-wrap"
                      style={{
                        background: isLight
                          ? 'rgba(0,0,0,0.04)'
                          : 'rgba(255,255,255,0.04)',
                      }}
                    >
                      {p.trecho}
                    </pre>
                  )}
                  <div className="flex flex-wrap gap-2 mt-2">
                    {onCorrigir && (
                      <button
                        type="button"
                        className="px-2 py-1 rounded-lg"
                        style={{ border: '1px solid rgba(212,175,55,0.3)', color: '#D4AF37' }}
                        onClick={(e) => {
                          e.stopPropagation()
                          onCorrigir(p)
                        }}
                      >
                        Corrigir no editor
                      </button>
                    )}
                    <button
                      type="button"
                      className="px-2 py-1 rounded-lg"
                      style={{ border: '1px solid rgba(255,255,255,0.15)', color: muted }}
                      onClick={(e) => {
                        e.stopPropagation()
                        setIgnorarId(p.id)
                      }}
                    >
                      Ignorar…
                    </button>
                  </div>
                  {ignorarId === p.id && (
                    <div className="mt-2 space-y-2" onClick={(e) => e.stopPropagation()}>
                      <textarea
                        value={justificativa}
                        onChange={(e) => setJustificativa(e.target.value)}
                        rows={2}
                        placeholder="Justificativa obrigatória"
                        className="w-full text-xs p-2 rounded-lg bg-transparent"
                        style={{ border: '1px solid rgba(255,255,255,0.15)', color: text }}
                      />
                      <button
                        type="button"
                        className="px-2 py-1 rounded-lg text-xs font-semibold"
                        style={{ background: 'rgba(212,175,55,0.2)', color: '#D4AF37' }}
                        onClick={() => void ignorar(p)}
                      >
                        Confirmar ignore
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ),
      )}

      {highlight && (
        <div>
          <h3 className="text-[10px] font-bold uppercase mb-2" style={{ color: muted }}>
            Trecho destacado
          </h3>
          <pre
            className="p-3 rounded-xl text-xs whitespace-pre-wrap"
            style={{
              background: 'rgba(212,175,55,0.08)',
              border: '1px solid rgba(212,175,55,0.25)',
              color: text,
            }}
          >
            {highlight}
          </pre>
        </div>
      )}

      {textoAnterior && (
        <div>
          <h3 className="text-[10px] font-bold uppercase mb-2" style={{ color: muted }}>
            Diff com versão anterior (resumo)
          </h3>
          <p className="text-xs" style={{ color: muted }}>
            Anterior: {textoAnterior.length} chars · Nova: {texto.length} chars · Δ{' '}
            {texto.length - textoAnterior.length}
          </p>
        </div>
      )}
    </div>
  )
}
