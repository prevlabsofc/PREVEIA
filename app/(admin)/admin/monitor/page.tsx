'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  ArrowLeft,
  Bell,
  Check,
  Loader2,
  Play,
  Power,
  RotateCcw,
  X,
} from 'lucide-react'
import type { AuthMonitor, FonteMonitorada, MonitorItem, ValorOficial } from '@/lib/monitor-fontes/tipos'

type Aba = 'pendentes' | 'aplicados' | 'historico' | 'fontes'

type Contadores = {
  pendentes: number
  aplicadosIa: number
  historico: number
  fontesComErro: number
}

export default function AdminMonitorPage() {
  const [isLight, setIsLight] = useState(false)
  const [aba, setAba] = useState<Aba>('pendentes')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [auth, setAuth] = useState<AuthMonitor | null>(null)
  const [contadores, setContadores] = useState<Contadores>({
    pendentes: 0,
    aplicadosIa: 0,
    historico: 0,
    fontesComErro: 0,
  })
  const [itens, setItens] = useState<MonitorItem[]>([])
  const [valores, setValores] = useState<ValorOficial[]>([])
  const [fontes, setFontes] = useState<FonteMonitorada[]>([])
  const [nivel, setNivel] = useState('')
  const [categoria, setCategoria] = useState('')
  const [comentario, setComentario] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    const check = () =>
      setIsLight(document.documentElement.classList.contains('light'))
    check()
    const obs = new MutationObserver(check)
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    })
    return () => obs.disconnect()
  }, [])

  const muted = isLight ? '#5E5E5E' : '#888'
  const text = isLight ? '#1E1E1E' : '#fff'
  const border = isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)'
  const surface = isLight ? '#fff' : 'rgba(255,255,255,0.03)'

  const podeAprovar = Boolean(auth?.podeAprovar)
  const somenteLeitura = Boolean(auth?.somenteLeitura)

  const carregar = useCallback(async () => {
    setLoading(true)
    setErro(null)
    try {
      const qs = new URLSearchParams({ aba })
      if (nivel) qs.set('nivel', nivel)
      if (categoria) qs.set('categoria', categoria)
      const res = await fetch(`/api/monitor-fontes?${qs}`)
      const data = (await res.json()) as {
        auth?: AuthMonitor
        contadores?: Contadores
        itens?: MonitorItem[]
        valores?: ValorOficial[]
        fontes?: FonteMonitorada[]
        error?: string
      }
      if (!res.ok) {
        setErro(data.error || 'Falha ao carregar')
        return
      }
      if (data.auth) setAuth(data.auth)
      if (data.contadores) setContadores(data.contadores)
      setItens(data.itens || [])
      setValores(data.valores || [])
      setFontes(data.fontes || [])
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro de rede')
    } finally {
      setLoading(false)
    }
  }, [aba, nivel, categoria])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const post = async (body: Record<string, unknown>) => {
    setBusy(true)
    setMsg(null)
    setErro(null)
    try {
      const res = await fetch('/api/monitor-fontes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = (await res.json()) as { ok?: boolean; error?: string; result?: unknown }
      if (!res.ok || data.ok === false) {
        setErro(data.error || 'Falha na ação')
        return
      }
      setMsg(
        body.acao === 'simulacao'
          ? 'Simulação concluída (nada alterado).'
          : 'Ação concluída.',
      )
      setComentario('')
      await carregar()
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro de rede')
    } finally {
      setBusy(false)
    }
  }

  const abas = useMemo(
    () =>
      [
        { id: 'pendentes' as const, label: `Pendentes (${contadores.pendentes})` },
        {
          id: 'aplicados' as const,
          label: `Aplicados pela IA (${contadores.aplicadosIa})`,
        },
        { id: 'historico' as const, label: `Histórico (${contadores.historico})` },
        {
          id: 'fontes' as const,
          label: `Fontes${contadores.fontesComErro ? ` ⚠${contadores.fontesComErro}` : ''}`,
        },
      ] as const,
    [contadores],
  )

  return (
    <div className="min-h-screen px-4 py-6 md:px-8" style={{ color: text }}>
      <div className="mx-auto max-w-5xl">
        <div className="mb-6 flex flex-wrap items-center gap-3">
          <Link
            href="/admin"
            className="inline-flex items-center gap-1 text-sm opacity-70 hover:opacity-100"
          >
            <ArrowLeft size={16} /> Admin
          </Link>
          <h1 className="text-xl font-semibold tracking-tight">
            Monitor de fontes oficiais
          </h1>
          {somenteLeitura && (
            <span
              className="rounded px-2 py-0.5 text-xs"
              style={{ background: border, color: muted }}
            >
              Super admin · modo leitura
            </span>
          )}
          {auth?.podeAprovar && auth.isSuperAdmin && !auth.isAdminConteudo && (
            <span
              className="rounded px-2 py-0.5 text-xs"
              style={{ background: border, color: muted }}
            >
              Fallback: sem admin_conteudo ativo
            </span>
          )}
        </div>

        <div className="mb-4 flex flex-wrap gap-2 text-sm" style={{ color: muted }}>
          <span className="inline-flex items-center gap-1">
            <Bell size={14} /> {contadores.pendentes} pendentes
          </span>
          <span>· {contadores.aplicadosIa} aplicados pela IA</span>
          <span>· {contadores.historico} no histórico</span>
        </div>

        <div className="mb-4 flex flex-wrap items-center gap-2">
          {abas.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => setAba(a.id)}
              className="rounded-md px-3 py-1.5 text-sm"
              style={{
                background: aba === a.id ? (isLight ? '#1E1E1E' : '#fff') : surface,
                color: aba === a.id ? (isLight ? '#fff' : '#111') : text,
                border: `1px solid ${border}`,
              }}
            >
              {a.label}
            </button>
          ))}
          <div className="ml-auto flex flex-wrap gap-2">
            <select
              value={nivel}
              onChange={(e) => setNivel(e.target.value)}
              className="rounded-md border px-2 py-1.5 text-sm bg-transparent"
              style={{ borderColor: border, color: text }}
            >
              <option value="">Nível</option>
              <option value="urgente">Urgente</option>
              <option value="importante">Importante</option>
              <option value="informativo">Informativo</option>
            </select>
            <select
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              className="rounded-md border px-2 py-1.5 text-sm bg-transparent"
              style={{ borderColor: border, color: text }}
            >
              <option value="">Categoria</option>
              <option value="valor">Valor</option>
              <option value="norma">Norma</option>
              <option value="jurisprudencia">Jurisprudência</option>
            </select>
            <button
              type="button"
              disabled={busy}
              onClick={() => void post({ acao: 'simulacao' })}
              className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-sm"
              style={{ border: `1px solid ${border}` }}
            >
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
              Rodar simulação
            </button>
          </div>
        </div>

        {somenteLeitura && (
          <p className="mb-3 text-sm" style={{ color: muted }}>
            Você vê o painel em leitura. Aprovação/rejeição fica com{' '}
            <strong>admin_conteudo</strong>.
          </p>
        )}

        {podeAprovar && aba === 'pendentes' && itens.length > 0 && (
          <div className="mb-3 flex flex-wrap items-end gap-2">
            <label className="flex flex-1 flex-col gap-1 text-xs" style={{ color: muted }}>
              Comentário (opcional, gravado na auditoria)
              <input
                value={comentario}
                onChange={(e) => setComentario(e.target.value)}
                className="rounded-md border px-2 py-1.5 text-sm bg-transparent"
                style={{ borderColor: border, color: text }}
                placeholder="Ex.: conferido no DOU"
              />
            </label>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void post({ acao: 'aprovar_todos', comentario: comentario || 'Aprovar todos' })
              }
              className="rounded-md px-3 py-1.5 text-sm"
              style={{ border: `1px solid ${border}` }}
            >
              Aprovar todos
            </button>
          </div>
        )}

        {msg && (
          <p className="mb-3 text-sm text-emerald-600 dark:text-emerald-400">{msg}</p>
        )}
        {erro && <p className="mb-3 text-sm text-red-500">{erro}</p>}

        {loading ? (
          <div className="flex items-center gap-2 py-12" style={{ color: muted }}>
            <Loader2 className="animate-spin" size={18} /> Carregando…
          </div>
        ) : aba === 'fontes' ? (
          <ul className="space-y-2">
            {fontes.map((f) => (
              <li
                key={f.id}
                className="rounded-lg p-3"
                style={{ border: `1px solid ${border}`, background: surface }}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-medium">{f.nome}</div>
                    <div className="text-xs mt-1" style={{ color: muted }}>
                      {f.categoria} · {f.tipo} · {f.frequencia}
                      {f.ultima_checagem
                        ? ` · checada ${new Date(f.ultima_checagem).toLocaleString('pt-BR')}`
                        : ' · nunca checada'}
                    </div>
                    {f.ultimo_erro && (
                      <div className="text-xs text-red-500 mt-1">
                        Erro ({f.erros_seguidos}x): {f.ultimo_erro}
                      </div>
                    )}
                    <a
                      href={f.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs underline opacity-70"
                    >
                      {f.url}
                    </a>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void post({
                        acao: 'toggle_fonte',
                        fonteId: f.id,
                        ativo: !f.ativo,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs"
                    style={{ border: `1px solid ${border}` }}
                  >
                    <Power size={12} /> {f.ativo ? 'Desligar' : 'Ligar'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : aba === 'aplicados' ? (
          <ul className="space-y-2">
            {valores.map((v) => (
              <li
                key={v.id}
                className="rounded-lg p-3"
                style={{ border: `1px solid ${border}`, background: surface }}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-medium">
                      {v.chave} ={' '}
                      {v.valor.toLocaleString('pt-BR', {
                        style: 'currency',
                        currency: 'BRL',
                      })}
                    </div>
                    <div className="text-xs mt-1" style={{ color: muted }}>
                      Vigência {v.vigencia_inicio} · {v.status} · por IA
                    </div>
                    <div className="text-xs mt-1" style={{ color: muted }}>
                      {v.trecho}
                    </div>
                  </div>
                  {podeAprovar && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void post({ acao: 'desfazer', valorId: v.id })}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs"
                      style={{ border: `1px solid ${border}` }}
                    >
                      <RotateCcw size={12} /> Desfazer
                    </button>
                  )}
                </div>
              </li>
            ))}
            {!valores.length && (
              <p style={{ color: muted }} className="text-sm">
                Nenhum valor aplicado pela IA.
              </p>
            )}
          </ul>
        ) : (
          <ul className="space-y-3">
            {itens.map((item) => (
              <li
                key={item.id}
                id={`item-${item.id}`}
                className="rounded-lg p-3"
                style={{ border: `1px solid ${border}`, background: surface }}
              >
                <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: muted }}>
                  <span className="uppercase tracking-wide">{item.nivel}</span>
                  <span>· {item.categoria}</span>
                  <span>· {item.status}</span>
                </div>
                <div className="mt-1 font-medium">{item.titulo}</div>
                {item.resumo && (
                  <p className="mt-1 text-sm whitespace-pre-line opacity-90">{item.resumo}</p>
                )}
                {item.o_que_mudou && (
                  <p className="mt-1 text-sm" style={{ color: muted }}>
                    Mudança: {item.o_que_mudou}
                  </p>
                )}
                <p className="mt-2 text-xs" style={{ color: muted }}>
                  Trecho: {item.trecho}
                </p>
                <a
                  href={item.fonte_url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs underline opacity-70"
                >
                  Fonte oficial
                </a>
                {(item.aprovado_por || item.rejeitado_por) && (
                  <p className="mt-2 text-xs" style={{ color: muted }}>
                    Auditoria:{' '}
                    {item.aprovado_em
                      ? `aprovado em ${new Date(item.aprovado_em).toLocaleString('pt-BR')}`
                      : item.rejeitado_em
                        ? `rejeitado em ${new Date(item.rejeitado_em).toLocaleString('pt-BR')}`
                        : ''}
                    {item.comentario ? ` — “${item.comentario}”` : ''}
                  </p>
                )}
                {podeAprovar && item.status === 'pendente' && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void post({
                          acao: 'aprovar',
                          itemId: item.id,
                          comentario,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-sm"
                      style={{ border: `1px solid ${border}` }}
                    >
                      <Check size={14} /> Aprovar
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void post({
                          acao: 'rejeitar',
                          itemId: item.id,
                          comentario,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-sm"
                      style={{ border: `1px solid ${border}` }}
                    >
                      <X size={14} /> Rejeitar
                    </button>
                  </div>
                )}
              </li>
            ))}
            {!itens.length && (
              <p style={{ color: muted }} className="text-sm">
                Nenhum item nesta aba.
              </p>
            )}
          </ul>
        )}
      </div>
    </div>
  )
}
