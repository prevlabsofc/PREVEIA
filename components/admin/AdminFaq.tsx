'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  CheckCircle,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
} from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import {
  STATUS_FAQ,
  type IaFaqItem,
  type StatusFaq,
} from '@/lib/ia/faq'

type Props = { isLight?: boolean }

const FORM_VAZIO = {
  id: '' as string,
  pergunta_canonica: '',
  variacoes: '',
  resposta_revisada: '',
  fonte_item_id: '',
  status: 'rascunho' as StatusFaq,
  validade_ate: '',
  observacoes: '',
}

export function AdminFaq({ isLight = false }: Props) {
  const [itens, setItens] = useState<IaFaqItem[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')
  const [busca, setBusca] = useState('')
  const [filtroStatus, setFiltroStatus] = useState('')
  const [form, setForm] = useState({ ...FORM_VAZIO })

  const corTexto = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#5E5E5E' : '#888'
  const inputCls = 'input-glass w-full px-3 text-sm'

  const carregar = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (busca.trim()) params.set('q', busca.trim())
      if (filtroStatus) params.set('status', filtroStatus)
      const res = await fetch(`/api/admin/faq?${params}`)
      const data = await res.json()
      setItens(data.itens || [])
      if (data.aviso) setMsg(data.aviso)
    } catch {
      setItens([])
      setMsg('Falha ao carregar FAQ')
    } finally {
      setLoading(false)
    }
  }, [busca, filtroStatus])

  useEffect(() => {
    void carregar()
  }, [carregar])

  function editar(item: IaFaqItem) {
    setForm({
      id: item.id,
      pergunta_canonica: item.pergunta_canonica,
      variacoes: (item.variacoes || []).join('\n'),
      resposta_revisada: item.resposta_revisada,
      fonte_item_id: item.fonte_item_id || '',
      status: item.status,
      validade_ate: item.validade_ate || '',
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
        pergunta_canonica: form.pergunta_canonica.trim(),
        variacoes: form.variacoes,
        resposta_revisada: form.resposta_revisada.trim(),
        fonte_item_id: form.fonte_item_id.trim() || null,
        status: form.status,
        validade_ate: form.validade_ate || null,
        observacoes: form.observacoes || null,
        marcar_revisado: marcarRevisado,
      }
      if (!payload.pergunta_canonica || !payload.resposta_revisada) {
        setMsg('Pergunta canônica e resposta revisada são obrigatórias')
        return
      }
      const res = await fetch('/api/admin/faq', {
        method: form.id ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) {
        setMsg(data.error || 'Falha ao salvar')
        return
      }
      setMsg(
        marcarRevisado
          ? 'Salvo e marcado como revisado hoje.'
          : 'FAQ salva.',
      )
      if (data.item) editar(data.item as IaFaqItem)
      await carregar()
    } catch {
      setMsg('Falha ao salvar')
    } finally {
      setSaving(false)
    }
  }

  async function excluir(id: string) {
    if (!confirm('Excluir esta FAQ?')) return
    setSaving(true)
    try {
      const res = await fetch(`/api/admin/faq?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      })
      const data = await res.json()
      if (!res.ok) {
        setMsg(data.error || 'Falha ao excluir')
        return
      }
      setMsg('FAQ excluída.')
      novo()
      await carregar()
    } catch {
      setMsg('Falha ao excluir')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <GlassCard>
        <div className="p-4 text-sm" style={{ color: muted }}>
          FAQ do chat (F4-07): respostas revisadas usadas só com similaridade
          muito alta. Cadastre ~20 perguntas frequentes (carência, idade,
          valores do ano, prazos). Após aplicar{' '}
          <code className="text-xs">_COPIAR_NO_SUPABASE_20261221_S_faq.sql</code>,
          comece em rascunho → revise → vigente.
        </div>
      </GlassCard>

      <div className="grid gap-4 lg:grid-cols-2">
        <GlassCard>
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold" style={{ color: corTexto }}>
                {form.id ? 'Editar FAQ' : 'Cadastrar FAQ'}
              </h3>
              <button
                type="button"
                onClick={novo}
                className="inline-flex items-center gap-1 text-xs"
                style={{ color: '#D4AF37' }}
              >
                <Plus size={14} /> Nova
              </button>
            </div>

            <label className="block text-xs" style={{ color: muted }}>
              Pergunta canônica
              <input
                className={`${inputCls} mt-1`}
                value={form.pergunta_canonica}
                onChange={(e) =>
                  setForm((f) => ({ ...f, pergunta_canonica: e.target.value }))
                }
                placeholder="Ex.: Qual a carência da aposentadoria por idade?"
              />
            </label>

            <label className="block text-xs" style={{ color: muted }}>
              Variações (uma por linha)
              <textarea
                className={`${inputCls} mt-1 min-h-[72px]`}
                value={form.variacoes}
                onChange={(e) =>
                  setForm((f) => ({ ...f, variacoes: e.target.value }))
                }
                placeholder="Quantos meses de carência para aposentadoria idade?&#10;Carência aposentadoria por idade"
              />
            </label>

            <label className="block text-xs" style={{ color: muted }}>
              Resposta revisada
              <textarea
                className={`${inputCls} mt-1 min-h-[140px]`}
                value={form.resposta_revisada}
                onChange={(e) =>
                  setForm((f) => ({ ...f, resposta_revisada: e.target.value }))
                }
              />
            </label>

            <label className="block text-xs" style={{ color: muted }}>
              Fonte (UUID do item da base jurídica, opcional)
              <input
                className={`${inputCls} mt-1`}
                value={form.fonte_item_id}
                onChange={(e) =>
                  setForm((f) => ({ ...f, fonte_item_id: e.target.value }))
                }
                placeholder="id de base_juridica_itens"
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="block text-xs" style={{ color: muted }}>
                Status
                <select
                  className={`${inputCls} mt-1`}
                  value={form.status}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      status: e.target.value as StatusFaq,
                    }))
                  }
                >
                  {STATUS_FAQ.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs" style={{ color: muted }}>
                Validade até
                <input
                  type="date"
                  className={`${inputCls} mt-1`}
                  value={form.validade_ate}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, validade_ate: e.target.value }))
                  }
                />
              </label>
            </div>

            <label className="block text-xs" style={{ color: muted }}>
              Observações
              <textarea
                className={`${inputCls} mt-1 min-h-[48px]`}
                value={form.observacoes}
                onChange={(e) =>
                  setForm((f) => ({ ...f, observacoes: e.target.value }))
                }
              />
            </label>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={saving}
                onClick={() => void salvar(false)}
                className="inline-flex items-center gap-1 rounded px-3 py-2 text-xs font-semibold"
                style={{ background: '#D4AF37', color: '#111' }}
              >
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                Salvar
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void salvar(true)}
                className="inline-flex items-center gap-1 rounded px-3 py-2 text-xs font-semibold border"
                style={{ borderColor: '#D4AF37', color: '#D4AF37' }}
              >
                <CheckCircle size={14} />
                Salvar e marcar revisado
              </button>
              {form.id ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void excluir(form.id)}
                  className="inline-flex items-center gap-1 rounded px-3 py-2 text-xs"
                  style={{ color: '#e57373' }}
                >
                  <Trash2 size={14} />
                  Excluir
                </button>
              ) : null}
            </div>

            {msg ? (
              <div className="text-xs" style={{ color: muted }}>
                {msg}
              </div>
            ) : null}
          </div>
        </GlassCard>

        <GlassCard>
          <div className="p-4 space-y-3">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2"
                  style={{ color: muted }}
                />
                <input
                  className={`${inputCls} pl-8`}
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  placeholder="Buscar pergunta ou resposta…"
                />
              </div>
              <select
                className={`${inputCls} w-auto`}
                value={filtroStatus}
                onChange={(e) => setFiltroStatus(e.target.value)}
              >
                <option value="">Todos</option>
                {STATUS_FAQ.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void carregar()}
                className="p-2"
                style={{ color: '#D4AF37' }}
                title="Atualizar"
              >
                <RefreshCw size={16} />
              </button>
            </div>

            {loading ? (
              <div className="flex items-center gap-2 text-sm" style={{ color: muted }}>
                <Loader2 size={16} className="animate-spin" /> Carregando…
              </div>
            ) : (
              <div className="space-y-2 max-h-[640px] overflow-y-auto">
                {itens.length === 0 ? (
                  <div className="text-center py-10 px-2">
                    <p className="text-sm" style={{ color: muted }}>
                      Nenhuma FAQ cadastrada ainda.
                    </p>
                    <p className="text-xs mt-1 mb-4" style={{ color: muted }}>
                      Cadastre perguntas revisadas manualmente — não inventamos
                      respostas jurídicas.
                    </p>
                    <button
                      type="button"
                      onClick={novo}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold"
                      style={{ background: '#D4AF37', color: '#111' }}
                    >
                      <Plus size={14} /> Adicionar item
                    </button>
                  </div>
                ) : (
                  itens.map((it) => (
                    <button
                      key={it.id}
                      type="button"
                      onClick={() => editar(it)}
                      className="w-full text-left rounded border px-3 py-2 hover:opacity-90"
                      style={{
                        borderColor: form.id === it.id ? '#D4AF37' : 'rgba(255,255,255,0.08)',
                        color: corTexto,
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-sm font-medium line-clamp-2">
                          {it.pergunta_canonica}
                        </div>
                        <span
                          className="shrink-0 text-[10px] uppercase tracking-wide"
                          style={{ color: '#D4AF37' }}
                        >
                          {it.usos_count} uso{it.usos_count === 1 ? '' : 's'}
                        </span>
                      </div>
                      <div className="mt-1 text-[11px]" style={{ color: muted }}>
                        {it.status}
                        {it.revisado_em
                          ? ` · revisado ${new Date(it.revisado_em).toLocaleDateString('pt-BR')}`
                          : ' · sem revisão'}
                        {it.validade_ate ? ` · válida até ${it.validade_ate}` : ''}
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </GlassCard>
      </div>
    </div>
  )
}
