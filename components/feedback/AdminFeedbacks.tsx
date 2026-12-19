'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2, RefreshCw } from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import type {
  ErroClienteAdmin,
  FeedbackNps,
  FeedbackProblema,
  FeedbackProblemaStatus,
} from '@/components/feedback/tipos'

type Props = { isLight?: boolean }

const STATUS_LABEL: Record<FeedbackProblemaStatus, string> = {
  aberto: 'Aberto',
  em_andamento: 'Em andamento',
  resolvido: 'Resolvido',
}

export function AdminFeedbacks({ isLight = false }: Props) {
  const [problemas, setProblemas] = useState<FeedbackProblema[]>([])
  const [nps, setNps] = useState<FeedbackNps[]>([])
  const [erros, setErros] = useState<ErroClienteAdmin[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<FeedbackProblema | null>(null)
  const [resposta, setResposta] = useState('')
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')
  const [aba, setAba] = useState<'problemas' | 'nps' | 'erros'>('problemas')
  const [codigoFiltro, setCodigoFiltro] = useState('')
  const [codigoAplicado, setCodigoAplicado] = useState('')

  const text = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#6B7280' : '#888'

  const carregar = useCallback(async (codigo?: string) => {
    setLoading(true)
    try {
      const qs = codigo?.trim()
        ? `?codigo=${encodeURIComponent(codigo.trim())}`
        : ''
      const res = await fetch(`/api/feedback/admin${qs}`)
      const data = (await res.json()) as {
        problemas?: FeedbackProblema[]
        nps?: FeedbackNps[]
        erros?: ErroClienteAdmin[]
        error?: string
      }
      setProblemas(data.problemas || [])
      setNps(data.nps || [])
      setErros(data.erros || [])
      if (data.error) setMsg(data.error)
    } catch {
      setMsg('Falha ao carregar feedbacks')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void carregar(codigoAplicado)
  }, [carregar, codigoAplicado])

  async function atualizarProblema(
    id: string,
    patch: { status?: FeedbackProblemaStatus; admin_resposta?: string },
  ) {
    setSaving(true)
    setMsg('')
    try {
      const res = await fetch(`/api/feedback/problema/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      })
      const data = (await res.json().catch(() => ({}))) as {
        error?: string
        problema?: FeedbackProblema
      }
      if (!res.ok) {
        setMsg(data.error || 'Falha ao atualizar')
        return
      }
      if (data.problema) {
        setProblemas((prev) =>
          prev.map((p) => (p.id === id ? { ...p, ...data.problema! } : p)),
        )
        setSelected((s) => (s?.id === id ? { ...s, ...data.problema! } : s))
      }
      setMsg('Atualizado.')
    } catch {
      setMsg('Falha de rede')
    } finally {
      setSaving(false)
    }
  }

  const mediaNps =
    nps.length > 0
      ? Math.round((nps.reduce((s, n) => s + n.nota, 0) / nps.length) * 10) / 10
      : null

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex gap-2 flex-wrap">
          {(
            [
              { id: 'problemas' as const, label: 'Problemas' },
              { id: 'erros' as const, label: 'Erros (MRP)' },
              { id: 'nps' as const, label: 'Satisfação (NPS)' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setAba(t.id)}
              className="text-xs px-3 py-1.5 rounded-lg font-bold"
              style={{
                background:
                  aba === t.id ? 'rgba(212,175,55,0.18)' : 'transparent',
                color: aba === t.id ? '#D4AF37' : muted,
                border:
                  aba === t.id
                    ? '1px solid rgba(212,175,55,0.35)'
                    : '1px solid transparent',
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <form
            className="flex items-center gap-1.5"
            onSubmit={(e) => {
              e.preventDefault()
              setCodigoAplicado(codigoFiltro.trim())
              if (codigoFiltro.trim()) setAba('erros')
            }}
          >
            <input
              value={codigoFiltro}
              onChange={(e) => setCodigoFiltro(e.target.value)}
              placeholder="MRP-SRV-…"
              className="text-xs px-2.5 py-1.5 rounded-lg font-mono"
              style={{
                background: isLight ? '#F5F5F5' : '#1A1A1A',
                color: text,
                border: '1px solid rgba(255,255,255,0.1)',
                width: '9.5rem',
              }}
              aria-label="Filtrar por código de erro"
            />
            <button
              type="submit"
              className="text-xs px-2.5 py-1.5 rounded-lg font-bold"
              style={{ background: 'rgba(212,175,55,0.18)', color: '#D4AF37' }}
            >
              Buscar
            </button>
            {codigoAplicado && (
              <button
                type="button"
                onClick={() => {
                  setCodigoFiltro('')
                  setCodigoAplicado('')
                }}
                className="text-[10px]"
                style={{ color: muted }}
              >
                Limpar
              </button>
            )}
          </form>
          <button
            type="button"
            onClick={() => void carregar(codigoAplicado)}
            className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg"
            style={{ color: muted, border: '1px solid rgba(255,255,255,0.08)' }}
          >
            <RefreshCw size={12} /> Atualizar
          </button>
        </div>
      </div>

      {msg && (
        <p className="text-xs" style={{ color: muted }}>
          {msg}
        </p>
      )}

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="animate-spin" color="#D4AF37" />
        </div>
      ) : aba === 'erros' ? (
        <GlassCard intensity={0.2} style={{ padding: 0, overflow: 'hidden' }}>
          {erros.length === 0 ? (
            <div className="text-center py-10 text-sm" style={{ color: muted }}>
              {codigoAplicado
                ? `Nenhum erro com código contendo “${codigoAplicado}”`
                : 'Nenhum erro registrado ainda'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                    {['Código', 'Tipo', 'Rota', 'Status', 'Origem', 'Advogado', 'Data'].map(
                      (h) => (
                        <th
                          key={h}
                          className="text-left px-4 py-3 text-xs font-bold"
                          style={{ color: muted }}
                        >
                          {h}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {erros.map((e) => (
                    <tr
                      key={e.id}
                      style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}
                    >
                      <td
                        className="px-4 py-3 font-mono text-xs font-bold"
                        style={{ color: '#F87171' }}
                      >
                        {e.codigo}
                      </td>
                      <td className="px-4 py-3 text-xs" style={{ color: text }}>
                        {e.tipo}
                      </td>
                      <td className="px-4 py-3 text-xs max-w-xs truncate" style={{ color: muted }}>
                        {e.metodo || ''} {e.rota_api || e.rota_tela || '—'}
                      </td>
                      <td className="px-4 py-3 text-xs" style={{ color: muted }}>
                        {e.status_http ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-xs" style={{ color: muted }}>
                        {e.origem_registro}
                      </td>
                      <td className="px-4 py-3 text-xs" style={{ color: muted }}>
                        {e.lawyer_name || e.lawyer_id.slice(0, 8)}
                      </td>
                      <td className="px-4 py-3 text-xs" style={{ color: muted }}>
                        {new Date(e.created_at).toLocaleString('pt-BR')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </GlassCard>
      ) : aba === 'problemas' ? (
        <>
          <div className="grid grid-cols-3 gap-3">
            {(
              [
                ['aberto', '#3B82F6'],
                ['em_andamento', '#F59E0B'],
                ['resolvido', '#22C55E'],
              ] as const
            ).map(([st, cor]) => (
              <GlassCard key={st} intensity={0.8} style={{ padding: 16 }}>
                <div className="text-xl font-black" style={{ color: text }}>
                  {problemas.filter((p) => p.status === st).length}
                </div>
                <div className="text-xs" style={{ color: cor }}>
                  {STATUS_LABEL[st]}
                </div>
              </GlassCard>
            ))}
          </div>
          <GlassCard intensity={0.2} style={{ padding: 0, overflow: 'hidden' }}>
            {problemas.length === 0 ? (
              <div className="text-center py-10 text-sm" style={{ color: muted }}>
                Nenhum relato ainda
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                      {['Descrição', 'Advogado', 'Status', 'Data', ''].map((h) => (
                        <th
                          key={h || 'a'}
                          className="text-left px-4 py-3 text-xs font-bold"
                          style={{ color: muted }}
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {problemas.map((p) => (
                      <tr
                        key={p.id}
                        style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}
                      >
                        <td
                          className="px-4 py-3 max-w-xs truncate"
                          style={{ color: text }}
                        >
                          {p.descricao}
                        </td>
                        <td className="px-4 py-3 text-xs" style={{ color: muted }}>
                          {p.lawyer_name || '—'}
                          <br />
                          {p.lawyer_email}
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={p.status}
                            onChange={(e) =>
                              void atualizarProblema(p.id, {
                                status: e.target.value as FeedbackProblemaStatus,
                              })
                            }
                            className="text-[10px] px-2 py-1 rounded-lg"
                            style={{
                              background: isLight ? '#F5F5F5' : '#1A1A1A',
                              color: text,
                              border: '1px solid rgba(255,255,255,0.1)',
                            }}
                          >
                            <option value="aberto">Aberto</option>
                            <option value="em_andamento">Em andamento</option>
                            <option value="resolvido">Resolvido</option>
                          </select>
                        </td>
                        <td className="px-4 py-3 text-xs" style={{ color: muted }}>
                          {new Date(p.created_at).toLocaleDateString('pt-BR')}
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => {
                              setSelected(p)
                              setResposta(p.admin_resposta || '')
                            }}
                            className="text-[10px] px-3 py-1.5 rounded-lg font-bold"
                            style={{
                              background: 'rgba(212,175,55,0.15)',
                              color: '#D4AF37',
                            }}
                          >
                            Ver / responder
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </GlassCard>
        </>
      ) : (
        <>
          <GlassCard intensity={0.8} style={{ padding: 20 }}>
            <div className="text-2xl font-black" style={{ color: text }}>
              {mediaNps != null ? mediaNps : '—'}
            </div>
            <div className="text-xs" style={{ color: muted }}>
              Média · {nps.length} resposta{nps.length === 1 ? '' : 's'}
            </div>
          </GlassCard>
          <GlassCard intensity={0.2} style={{ padding: 0, overflow: 'hidden' }}>
            {nps.length === 0 ? (
              <div className="text-center py-10 text-sm" style={{ color: muted }}>
                Nenhuma nota ainda
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                      {['Nota', 'Comentário', 'Advogado', 'Gatilho', 'Data'].map(
                        (h) => (
                          <th
                            key={h}
                            className="text-left px-4 py-3 text-xs font-bold"
                            style={{ color: muted }}
                          >
                            {h}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {nps.map((n) => (
                      <tr
                        key={n.id}
                        style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}
                      >
                        <td className="px-4 py-3 font-bold" style={{ color: '#D4AF37' }}>
                          {n.nota}
                        </td>
                        <td
                          className="px-4 py-3 max-w-sm truncate"
                          style={{ color: text }}
                        >
                          {n.comentario || '—'}
                        </td>
                        <td className="px-4 py-3 text-xs" style={{ color: muted }}>
                          {n.lawyer_name || '—'}
                          <br />
                          {n.lawyer_email}
                        </td>
                        <td className="px-4 py-3 text-xs" style={{ color: muted }}>
                          {n.gatilho}
                        </td>
                        <td className="px-4 py-3 text-xs" style={{ color: muted }}>
                          {new Date(n.created_at).toLocaleDateString('pt-BR')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </GlassCard>
        </>
      )}

      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(8px)' }}
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl p-6 max-h-[90vh] overflow-y-auto"
            style={{
              background: isLight ? '#FFFFFF' : '#0A0A0A',
              border: '1px solid rgba(212,175,55,0.2)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-bold mb-1" style={{ color: text }}>
              Relato
            </h2>
            <p className="text-xs mb-3" style={{ color: muted }}>
              {selected.lawyer_name} · {selected.lawyer_email}
              {selected.pagina_atual ? ` · ${selected.pagina_atual}` : ''}
            </p>
            <div
              className="p-3 rounded-xl mb-3 text-sm"
              style={{
                background: isLight ? '#F5F5F5' : 'rgba(255,255,255,0.03)',
                color: isLight ? '#374151' : '#d1d5db',
              }}
            >
              {selected.descricao}
            </div>
            {selected.navegador && (
              <p className="text-[10px] mb-2 break-all" style={{ color: muted }}>
                Navegador: {selected.navegador}
              </p>
            )}
            {selected.screenshot_data && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={selected.screenshot_data}
                alt="Print do relato"
                className="w-full rounded-xl mb-3 border"
                style={{ borderColor: 'rgba(255,255,255,0.08)' }}
              />
            )}
            <label className="block text-xs font-medium mb-1" style={{ color: muted }}>
              Resposta
            </label>
            <textarea
              value={resposta}
              onChange={(e) => setResposta(e.target.value)}
              rows={4}
              className="w-full rounded-xl px-3 py-2 text-sm outline-none mb-3"
              style={{
                background: isLight ? '#F5F5F5' : '#141410',
                border: '1px solid rgba(255,255,255,0.1)',
                color: text,
              }}
              spellCheck
            />
            <div className="flex gap-2">
              <button
                type="button"
                disabled={saving || !resposta.trim()}
                onClick={() =>
                  void atualizarProblema(selected.id, {
                    admin_resposta: resposta.trim(),
                    status: 'resolvido',
                  })
                }
                className="flex-1 py-2.5 rounded-xl text-sm font-bold disabled:opacity-50"
                style={{ background: '#D4AF37', color: '#000' }}
              >
                {saving ? 'Salvando…' : 'Responder e resolver'}
              </button>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="px-4 py-2.5 rounded-xl text-sm"
                style={{
                  border: '1px solid rgba(255,255,255,0.1)',
                  color: muted,
                }}
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
