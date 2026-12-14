'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Download,
  FileText,
  Loader2,
  RefreshCw,
} from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { AdminNavShell } from '@/components/admin/AdminNavShell'
import type { RelatorioCompleto, PeriodoPreset } from '@/lib/relatorios'

export default function AdminRelatoriosPage() {
  const [periodo, setPeriodo] = useState<PeriodoPreset>('30d')
  const [officeId, setOfficeId] = useState('')
  const [inicio, setInicio] = useState('')
  const [fim, setFim] = useState('')
  const [loading, setLoading] = useState(true)
  const [relatorio, setRelatorio] = useState<RelatorioCompleto | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [offices, setOffices] = useState<{ id: string; nome: string }[]>([])

  const carregar = useCallback(async () => {
    setLoading(true)
    setErro(null)
    try {
      const q = new URLSearchParams({ periodo })
      if (officeId) q.set('office_id', officeId)
      if (periodo === 'custom') {
        if (inicio) q.set('inicio', new Date(inicio).toISOString())
        if (fim) q.set('fim', new Date(fim).toISOString())
      }
      const res = await fetch(`/api/admin/relatorios?${q}`)
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'forbidden')
      setRelatorio(json.relatorio)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro')
      setRelatorio(null)
    } finally {
      setLoading(false)
    }
  }, [periodo, officeId, inicio, fim])

  useEffect(() => {
    void carregar()
  }, [carregar])

  useEffect(() => {
    // Lista escritórios a partir do relatório ou overview
    void (async () => {
      try {
        const res = await fetch('/api/admin/overview')
        if (!res.ok) return
        const json = await res.json()
        const list = (json.offices || json.escritorios || []) as {
          id: string
          nome?: string
          name?: string
        }[]
        if (Array.isArray(list) && list.length) {
          setOffices(
            list.map((o) => ({
              id: o.id,
              nome: o.nome || o.name || o.id.slice(0, 8),
            })),
          )
        }
      } catch {
        /* opcional */
      }
    })()
  }, [])

  function exportar(formato: 'csv' | 'html') {
    const q = new URLSearchParams({ periodo, formato })
    if (officeId) q.set('office_id', officeId)
    if (periodo === 'custom') {
      if (inicio) q.set('inicio', new Date(inicio).toISOString())
      if (fim) q.set('fim', new Date(fim).toISOString())
    }
    window.open(`/api/admin/relatorios?${q}`, '_blank')
  }

  const g = relatorio?.usoGeral
  const muted = '#888'
  const text = '#fff'

  return (
    <AdminNavShell title="Relatórios">
    <div style={{ color: text }}>
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <p className="text-sm" style={{ color: muted }}>
              Só contagens — sem dados pessoais de clientes. Super admin.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void carregar()}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs"
              style={{ border: '1px solid rgba(255,255,255,0.1)', color: muted }}
            >
              <RefreshCw size={14} /> Atualizar
            </button>
            <button
              type="button"
              onClick={() => exportar('csv')}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold"
              style={{ background: 'rgba(212,175,55,0.15)', color: '#D4AF37' }}
            >
              <Download size={14} /> CSV
            </button>
            <button
              type="button"
              onClick={() => exportar('html')}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold"
              style={{ background: 'rgba(212,175,55,0.15)', color: '#D4AF37' }}
            >
              <FileText size={14} /> PDF / HTML
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 mb-6">
          {(['7d', '30d', '90d', 'custom'] as PeriodoPreset[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriodo(p)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold"
              style={{
                background:
                  periodo === p ? 'rgba(212,175,55,0.2)' : 'transparent',
                color: periodo === p ? '#D4AF37' : muted,
                border: '1px solid rgba(212,175,55,0.25)',
              }}
            >
              {p === 'custom' ? 'Personalizado' : p}
            </button>
          ))}
          <select
            value={officeId}
            onChange={(e) => setOfficeId(e.target.value)}
            className="px-3 py-1.5 rounded-lg text-xs bg-transparent"
            style={{ border: '1px solid rgba(255,255,255,0.12)', color: text }}
          >
            <option value="">Todos os escritórios</option>
            {offices.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nome}
              </option>
            ))}
          </select>
          {periodo === 'custom' && (
            <>
              <input
                type="date"
                value={inicio}
                onChange={(e) => setInicio(e.target.value)}
                className="px-2 py-1.5 rounded-lg text-xs bg-transparent"
                style={{ border: '1px solid rgba(255,255,255,0.12)', color: text }}
              />
              <input
                type="date"
                value={fim}
                onChange={(e) => setFim(e.target.value)}
                className="px-2 py-1.5 rounded-lg text-xs bg-transparent"
                style={{ border: '1px solid rgba(255,255,255,0.12)', color: text }}
              />
            </>
          )}
        </div>

        {loading && (
          <div className="flex justify-center py-20">
            <Loader2 className="animate-spin" style={{ color: muted }} />
          </div>
        )}
        {erro && (
          <p className="text-sm" style={{ color: '#EF4444' }}>
            {erro}
          </p>
        )}

        {!loading && relatorio && g && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                ['Escritórios ativos', g.escritoriosAtivos],
                ['Usuários (dia)', g.usuariosAtivosDiario],
                ['Usuários (semana)', g.usuariosAtivosSemanal],
                ['Usuários (mês)', g.usuariosAtivosMensal],
                ['Petições', g.peticoes],
                ['Mensagens IA', g.mensagens],
                ['Contratos', g.contratos],
                ['Docs gerados', g.documentosGerados],
              ].map(([label, val]) => (
                <GlassCard key={String(label)} style={{ padding: 20 }}>
                  <div className="text-[10px] uppercase tracking-wider px-0.5" style={{ color: muted }}>
                    {label}
                  </div>
                  <div className="text-2xl font-bold mt-1 px-0.5 tabular-nums">{val}</div>
                </GlassCard>
              ))}
            </div>

            <GlassCard style={{ padding: 20 }}>
              <h2 className="text-sm font-bold mb-3">Uso por recurso</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-separate border-spacing-x-4 border-spacing-y-1">
                  <thead>
                    <tr style={{ color: muted }}>
                      <th className="text-left py-2 px-2">Recurso</th>
                      <th className="text-left px-2">Ação</th>
                      <th className="text-right px-2">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {relatorio.usoPorRecurso.maisUsados.map((i) => (
                      <tr key={`${i.recurso}-${i.acao}`}>
                        <td className="py-2 px-2">{i.recurso}</td>
                        <td className="px-2">{i.acao}</td>
                        <td className="text-right px-2 tabular-nums">{i.total}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {relatorio.usoPorRecurso.nuncaUsados.length > 0 && (
                <p className="text-xs mt-3" style={{ color: muted }}>
                  Nunca usados: {relatorio.usoPorRecurso.nuncaUsados.join(', ')}
                </p>
              )}
            </GlassCard>

            <GlassCard style={{ padding: 20 }}>
              <h2 className="text-sm font-bold mb-3">Por escritório</h2>
              <div className="overflow-x-auto max-h-80 overflow-y-auto">
                <table className="w-full text-xs border-separate border-spacing-x-4 border-spacing-y-1">
                  <thead>
                    <tr style={{ color: muted }}>
                      <th className="text-left py-2 px-2">Nome</th>
                      <th className="text-right px-2">Usos</th>
                      <th className="text-left px-2">Último acesso</th>
                      <th className="text-right px-2">Cota</th>
                      <th className="text-left px-2">Funções off</th>
                    </tr>
                  </thead>
                  <tbody>
                    {relatorio.porEscritorio.slice(0, 40).map((e) => (
                      <tr key={e.officeId}>
                        <td className="py-2 px-2">{e.nome}</td>
                        <td className="text-right px-2 tabular-nums">{e.usos}</td>
                        <td className="px-2 tabular-nums whitespace-nowrap">
                          {e.ultimoAcesso ? e.ultimoAcesso.slice(0, 10) : '—'}
                        </td>
                        <td className="text-right px-2 tabular-nums">{e.cotaUsada}</td>
                        <td className="px-2">{e.funcoesDesligadas.join(', ') || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </GlassCard>

            <GlassCard style={{ padding: 20 }}>
              <h2 className="text-sm font-bold mb-3">Custo IA × margem</h2>
              <div className="overflow-x-auto max-h-72 overflow-y-auto">
                <table className="w-full text-xs border-separate border-spacing-x-4 border-spacing-y-1">
                  <thead>
                    <tr style={{ color: muted }}>
                      <th className="text-left py-2 px-2">Escritório</th>
                      <th className="text-right px-2">Custo R$</th>
                      <th className="text-right px-2">Chamadas</th>
                      <th className="text-right px-2">Receita est.</th>
                      <th className="text-right px-2">Margem</th>
                      <th className="text-left px-2">Plano</th>
                    </tr>
                  </thead>
                  <tbody>
                    {relatorio.custoIa.slice(0, 40).map((c) => (
                      <tr key={c.officeId}>
                        <td className="py-2 px-2">{c.nome}</td>
                        <td className="text-right px-2 tabular-nums">{c.custoBrl.toFixed(2)}</td>
                        <td className="text-right px-2 tabular-nums">{c.chamadas}</td>
                        <td className="text-right px-2 tabular-nums">{c.receitaEstimadaBrl}</td>
                        <td className="text-right px-2 tabular-nums">{c.margemBrl.toFixed(2)}</td>
                        <td className="px-2">{c.plano || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </GlassCard>

            <GlassCard>
              <h2 className="text-sm font-bold mb-3">Retenção / risco (7+ dias sem uso)</h2>
              {relatorio.retencaoRisco.length === 0 ? (
                <p className="text-xs" style={{ color: muted }}>
                  Nenhum escritório em risco no filtro atual.
                </p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {relatorio.retencaoRisco.slice(0, 30).map((r) => (
                    <li key={r.officeId} className="flex justify-between gap-3">
                      <span>{r.nome}</span>
                      <span style={{ color: '#EF4444' }}>
                        {r.diasSemUso} dias
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </GlassCard>
          </div>
        )}
      </div>
    </div>
    </AdminNavShell>
  )
}
