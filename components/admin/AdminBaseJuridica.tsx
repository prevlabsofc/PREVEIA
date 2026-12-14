'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Upload,
  ArrowUpCircle,
} from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import {
  DIAS_ALERTA_REVISAO,
  itemPrecisaAtencao,
  STATUS_BASE_JURIDICA,
  TIPOS_BASE_JURIDICA,
  type BaseJuridicaItem,
  type StatusBaseJuridica,
  type TipoBaseJuridica,
} from '@/lib/base-juridica'

type Props = { isLight?: boolean }

type LinhaRecusadaImport = {
  linha: number
  identificador: string
  motivo: string
  tipo?: string
}

const FORM_VAZIO = {
  id: '' as string,
  tipo: 'lei' as TipoBaseJuridica,
  identificador: '',
  ementa: '',
  fonte_url: '',
  vigencia_inicio: '',
  vigencia_fim: '',
  status: 'rascunho' as StatusBaseJuridica,
  observacoes: '',
}

export function AdminBaseJuridica({ isLight = false }: Props) {
  const [itens, setItens] = useState<BaseJuridicaItem[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')
  const [busca, setBusca] = useState('')
  const [filtroStatus, setFiltroStatus] = useState('')
  const [form, setForm] = useState({ ...FORM_VAZIO })
  const [csvText, setCsvText] = useState('')
  const [importando, setImportando] = useState(false)
  const [simularImport, setSimularImport] = useState(true)
  const [rejeitadosCarga, setRejeitadosCarga] = useState<LinhaRecusadaImport[]>([])
  const [promovendoId, setPromovendoId] = useState<string | null>(null)

  const corTexto = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#5E5E5E' : '#888'
  const inputCls = 'input-glass w-full px-3 text-sm'

  const rascunhos = useMemo(
    () => itens.filter((it) => it.status === 'rascunho'),
    [itens],
  )

  const carregar = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (busca.trim()) params.set('q', busca.trim())
      if (filtroStatus) params.set('status', filtroStatus)
      const res = await fetch(`/api/base-juridica?${params}`)
      const data = await res.json()
      setItens(data.itens || [])
      if (data.aviso) setMsg(data.aviso)
    } catch {
      setItens([])
      setMsg('Falha ao carregar base jurídica')
    } finally {
      setLoading(false)
    }
  }, [busca, filtroStatus])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const alertas = useMemo(() => {
    return itens.filter((it) => {
      const a = itemPrecisaAtencao(it)
      return a.vencido || a.semRevisao
    })
  }, [itens])

  function editar(item: BaseJuridicaItem) {
    setForm({
      id: item.id,
      tipo: item.tipo,
      identificador: item.identificador,
      ementa: item.ementa || '',
      fonte_url: item.fonte_url || '',
      vigencia_inicio: item.vigencia_inicio || '',
      vigencia_fim: item.vigencia_fim || '',
      status: item.status,
      observacoes: item.observacoes || '',
    })
    setMsg('')
  }

  function novo() {
    setForm({ ...FORM_VAZIO })
    setMsg('')
  }

  async function salvar(marcarRevisado: boolean) {
    setSaving(true)
    setMsg('')
    try {
      const payload = {
        id: form.id || undefined,
        tipo: form.tipo,
        identificador: form.identificador.trim(),
        ementa: form.ementa || null,
        fonte_url: form.fonte_url || null,
        vigencia_inicio: form.vigencia_inicio || null,
        vigencia_fim: form.vigencia_fim || null,
        status: form.status,
        observacoes: form.observacoes || null,
        marcar_revisado: marcarRevisado,
      }
      if (!payload.identificador) {
        setMsg('Identificador obrigatório')
        return
      }
      const res = await fetch('/api/base-juridica', {
        method: form.id ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) {
        setMsg(data.error || 'Falha ao salvar')
        return
      }
      setMsg(marcarRevisado ? 'Salvo e marcado como revisado hoje.' : 'Item salvo.')
      if (data.item) editar(data.item as BaseJuridicaItem)
      await carregar()
    } catch {
      setMsg('Falha ao salvar')
    } finally {
      setSaving(false)
    }
  }

  async function excluir(id: string) {
    if (!confirm('Excluir este item da base?')) return
    setSaving(true)
    try {
      const res = await fetch(`/api/base-juridica?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      })
      const data = await res.json()
      if (!res.ok) {
        setMsg(data.error || 'Falha ao excluir')
        return
      }
      setMsg('Item excluído.')
      novo()
      await carregar()
    } catch {
      setMsg('Falha ao excluir')
    } finally {
      setSaving(false)
    }
  }

  async function promoverVigente(item: BaseJuridicaItem) {
    if (!confirm(`Promover a vigente?\n${item.identificador}`)) return
    setPromovendoId(item.id)
    setMsg('')
    try {
      const res = await fetch('/api/base-juridica', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: item.id,
          tipo: item.tipo,
          identificador: item.identificador,
          ementa: item.ementa,
          fonte_url: item.fonte_url,
          vigencia_inicio: item.vigencia_inicio,
          vigencia_fim: item.vigencia_fim,
          status: 'vigente',
          observacoes: item.observacoes,
          marcar_revisado: true,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setMsg(data.error || 'Falha ao promover')
        return
      }
      setMsg(`Promovido a vigente: ${item.identificador}`)
      await carregar()
    } catch {
      setMsg('Falha ao promover')
    } finally {
      setPromovendoId(null)
    }
  }

  async function importarCsv() {
    setImportando(true)
    setMsg('')
    try {
      const res = await fetch('/api/base-juridica/importar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csv: csvText, simular: simularImport }),
      })
      const data = await res.json()
      if (!res.ok) {
        setMsg(data.error || 'Falha na importação')
        return
      }
      const rejeitados = Array.isArray(data.linhas)
        ? (data.linhas as Array<Record<string, unknown>>)
            .filter((l) => l.resultado === 'recusada')
            .map((l) => ({
              linha: Number(l.linha) || 0,
              identificador: String(l.identificador || ''),
              motivo: String(l.motivo || ''),
              tipo: l.tipo != null ? String(l.tipo) : undefined,
            }))
        : []
      setRejeitadosCarga(rejeitados)
      const tiposResumo = data.porTipo
        ? Object.entries(data.porTipo as Record<string, number>)
            .map(([k, v]) => `${k}:${v}`)
            .join(', ')
        : ''
      setMsg(
        `${data.simular ? '[Simular] ' : ''}Lidas: ${data.linhasLidas ?? data.importados}. ` +
          `Importadas: ${data.importadas ?? data.importados}. ` +
          `Recusadas: ${data.recusadas ?? data.falhas}` +
          (data.recusadasPorTipo != null
            ? ` (por tipo: ${data.recusadasPorTipo})`
            : '') +
          `. Descartadas: ${(data.colunasDescartadas || []).length}. ` +
          (tiposResumo ? `Por tipo: ${tiposResumo}. ` : '') +
          `${data.aviso || ''}`,
      )
      if (!simularImport) {
        setCsvText('')
        await carregar()
      }
    } catch {
      setMsg('Falha na importação')
    } finally {
      setImportando(false)
    }
  }

  return (
    <div className="space-y-4">
      {(rejeitadosCarga.length > 0 || rascunhos.length > 0) && (
        <div className="grid gap-4 lg:grid-cols-2">
          <GlassCard>
            <div className="p-4 space-y-2">
              <h3 className="text-sm font-bold" style={{ color: corTexto }}>
                Rejeitados da última carga ({rejeitadosCarga.length})
              </h3>
              {rejeitadosCarga.length === 0 ? (
                <p className="text-xs" style={{ color: muted }}>
                  Nenhuma linha recusada na última importação/simulação.
                </p>
              ) : (
                <div className="max-h-[180px] overflow-y-auto space-y-1">
                  {rejeitadosCarga.map((r) => (
                    <div
                      key={`${r.linha}-${r.identificador}-${r.motivo}`}
                      className="rounded-lg px-2 py-1.5 text-[11px]"
                      style={{ background: 'rgba(239,68,68,0.08)', color: corTexto }}
                    >
                      <div className="font-medium">
                        L{r.linha} {r.identificador || '(sem id)'}
                        {r.tipo ? ` · ${r.tipo}` : ''}
                      </div>
                      <div style={{ color: muted }}>{r.motivo}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </GlassCard>
          <GlassCard>
            <div className="p-4 space-y-2">
              <h3 className="text-sm font-bold" style={{ color: corTexto }}>
                Rascunhos — promover a vigente ({rascunhos.length})
              </h3>
              {rascunhos.length === 0 ? (
                <p className="text-xs" style={{ color: muted }}>
                  Nenhum item em rascunho.
                </p>
              ) : (
                <div className="max-h-[180px] overflow-y-auto space-y-1">
                  {rascunhos.map((it) => (
                    <div
                      key={it.id}
                      className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[11px]"
                      style={{ background: 'rgba(255,255,255,0.03)', color: corTexto }}
                    >
                      <button
                        type="button"
                        className="flex-1 text-left truncate"
                        onClick={() => editar(it)}
                        title={it.identificador}
                      >
                        <span className="font-medium">{it.identificador}</span>
                        <span style={{ color: muted }}> · {it.tipo}</span>
                      </button>
                      <button
                        type="button"
                        disabled={promovendoId === it.id}
                        onClick={() => void promoverVigente(it)}
                        className="inline-flex items-center gap-1 shrink-0 rounded px-2 py-1"
                        style={{ background: 'rgba(34,197,94,0.12)', color: '#22c55e' }}
                        title="Promover a vigente"
                      >
                        {promovendoId === it.id ? (
                          <Loader2 size={12} className="animate-spin" />
                        ) : (
                          <ArrowUpCircle size={12} />
                        )}
                        Vigente
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </GlassCard>
        </div>
      )}

      {alertas.length > 0 && (
        <GlassCard>
          <div className="flex items-start gap-2 p-4" style={{ color: '#D4AF37' }}>
            <AlertTriangle size={18} className="mt-0.5 shrink-0" />
            <div className="text-sm">
              <div className="font-semibold">
                {alertas.length} item(ns) precisam de atenção
              </div>
              <div className="text-xs mt-1" style={{ color: muted }}>
                Vencidos (vigência fim) ou sem revisão há mais de {DIAS_ALERTA_REVISAO}{' '}
                dias. Revise e use &quot;Salvar e marcar revisado&quot;.
              </div>
            </div>
          </div>
        </GlassCard>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <GlassCard>
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold" style={{ color: corTexto }}>
                {form.id ? 'Editar item' : 'Cadastrar item'}
              </h3>
              <button
                type="button"
                onClick={novo}
                className="inline-flex items-center gap-1 text-xs"
                style={{ color: '#D4AF37' }}
              >
                <Plus size={14} /> Novo
              </button>
            </div>

            <label className="block text-xs" style={{ color: muted }}>
              Tipo
              <select
                className={`${inputCls} mt-1`}
                value={form.tipo}
                onChange={(e) =>
                  setForm((f) => ({ ...f, tipo: e.target.value as TipoBaseJuridica }))
                }
              >
                {TIPOS_BASE_JURIDICA.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs" style={{ color: muted }}>
              Identificador (ex.: Lei 8.213/1991, art. 25, II)
              <input
                className={`${inputCls} mt-1`}
                value={form.identificador}
                onChange={(e) => setForm((f) => ({ ...f, identificador: e.target.value }))}
                placeholder="Forma canônica para comparação"
              />
            </label>

            <label className="block text-xs" style={{ color: muted }}>
              Ementa / texto curto
              <textarea
                className={`${inputCls} mt-1 min-h-[72px]`}
                value={form.ementa}
                onChange={(e) => setForm((f) => ({ ...f, ementa: e.target.value }))}
              />
            </label>

            <label className="block text-xs" style={{ color: muted }}>
              Fonte (URL oficial)
              <input
                className={`${inputCls} mt-1`}
                value={form.fonte_url}
                onChange={(e) => setForm((f) => ({ ...f, fonte_url: e.target.value }))}
                placeholder="https://..."
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="block text-xs" style={{ color: muted }}>
                Vigência início
                <input
                  type="date"
                  className={`${inputCls} mt-1`}
                  value={form.vigencia_inicio}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, vigencia_inicio: e.target.value }))
                  }
                />
              </label>
              <label className="block text-xs" style={{ color: muted }}>
                Vigência fim
                <input
                  type="date"
                  className={`${inputCls} mt-1`}
                  value={form.vigencia_fim}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, vigencia_fim: e.target.value }))
                  }
                />
              </label>
            </div>

            <label className="block text-xs" style={{ color: muted }}>
              Status
              <select
                className={`${inputCls} mt-1`}
                value={form.status}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    status: e.target.value as StatusBaseJuridica,
                  }))
                }
              >
                {STATUS_BASE_JURIDICA.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs" style={{ color: muted }}>
              Observações
              <input
                className={`${inputCls} mt-1`}
                value={form.observacoes}
                onChange={(e) => setForm((f) => ({ ...f, observacoes: e.target.value }))}
                placeholder="rascunho — revisar"
              />
            </label>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={saving}
                onClick={() => void salvar(false)}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium"
                style={{ background: 'rgba(212,175,55,0.15)', color: '#D4AF37' }}
              >
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                Salvar
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void salvar(true)}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium"
                style={{ background: 'rgba(34,197,94,0.12)', color: '#22c55e' }}
              >
                <CheckCircle size={14} />
                Salvar e marcar revisado hoje
              </button>
              {form.id ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void excluir(form.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium"
                  style={{ color: '#ef4444' }}
                >
                  <Trash2 size={14} /> Excluir
                </button>
              ) : null}
            </div>
            {msg ? (
              <p className="text-xs" style={{ color: muted }}>
                {msg}
              </p>
            ) : null}
          </div>
        </GlassCard>

        <div className="space-y-4">
          <GlassCard>
            <div className="p-4 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[160px]">
                  <Search
                    size={14}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2"
                    style={{ color: muted }}
                  />
                  <input
                    className={`${inputCls} pl-8`}
                    placeholder="Buscar…"
                    value={busca}
                    onChange={(e) => setBusca(e.target.value)}
                  />
                </div>
                <select
                  className={inputCls}
                  style={{ width: 140 }}
                  value={filtroStatus}
                  onChange={(e) => setFiltroStatus(e.target.value)}
                >
                  <option value="">Todos status</option>
                  {STATUS_BASE_JURIDICA.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void carregar()}
                  className="p-2 rounded-lg"
                  style={{ color: '#D4AF37' }}
                  aria-label="Atualizar"
                >
                  <RefreshCw size={16} />
                </button>
              </div>

              {loading ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="animate-spin" style={{ color: muted }} />
                </div>
              ) : (
                <div className="max-h-[420px] overflow-y-auto space-y-1">
                  {itens.length === 0 ? (
                    <p className="text-xs py-4" style={{ color: muted }}>
                      Nenhum item. Cadastre ou importe CSV (sempre como rascunho).
                    </p>
                  ) : (
                    itens.map((it) => {
                      const a = itemPrecisaAtencao(it)
                      return (
                        <button
                          key={it.id}
                          type="button"
                          onClick={() => editar(it)}
                          className="w-full text-left rounded-lg px-3 py-2 text-xs transition-colors"
                          style={{
                            background:
                              form.id === it.id
                                ? 'rgba(212,175,55,0.1)'
                                : 'rgba(255,255,255,0.02)',
                            color: corTexto,
                            border:
                              a.vencido || a.semRevisao
                                ? '1px solid rgba(245,158,11,0.35)'
                                : '1px solid transparent',
                          }}
                        >
                          <div className="font-medium truncate">{it.identificador}</div>
                          <div className="flex gap-2 mt-0.5" style={{ color: muted }}>
                            <span>{it.tipo}</span>
                            <span>·</span>
                            <span>{it.status}</span>
                            {a.vencido ? <span style={{ color: '#ef4444' }}>vencido</span> : null}
                            {a.semRevisao ? (
                              <span style={{ color: '#F59E0B' }}>sem revisão 30d</span>
                            ) : null}
                          </div>
                        </button>
                      )
                    })
                  )}
                </div>
              )}
            </div>
          </GlassCard>

          <GlassCard>
            <div className="p-4 space-y-2">
              <h3 className="text-sm font-bold" style={{ color: corTexto }}>
                Importar CSV
              </h3>
              <p className="text-[11px]" style={{ color: muted }}>
                Cabeçalhos por sinônimo (ex.: ementa / texto curto, fonte oficial). Itens
                entram como <strong>rascunho</strong> — nunca vigente direto.
              </p>
              <textarea
                className={`${inputCls} min-h-[100px] font-mono text-[11px]`}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder="benefício,tipo,identificador,ementa / texto curto,..."
              />
              <label
                className="flex items-center gap-2 text-[11px]"
                style={{ color: muted }}
              >
                <input
                  type="checkbox"
                  checked={simularImport}
                  onChange={(e) => setSimularImport(e.target.checked)}
                />
                Modo simular (dry-run — não grava)
              </label>
              <button
                type="button"
                disabled={importando || !csvText.trim()}
                onClick={() => void importarCsv()}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium disabled:opacity-50"
                style={{ background: 'rgba(212,175,55,0.15)', color: '#D4AF37' }}
              >
                {importando ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Upload size={14} />
                )}
                {simularImport ? 'Simular importação' : 'Importar'}
              </button>
            </div>
          </GlassCard>
        </div>
      </div>
    </div>
  )
}
