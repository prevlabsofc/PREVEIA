'use client'

import { useEffect, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import {
  Check,
  Copy,
  Link2,
  Loader2,
  Mail,
  Plus,
  ShieldOff,
  Trash2,
} from 'lucide-react'
import type { Database } from '@/lib/supabase/database.types'

type Props = {
  clientId: string
  isLight?: boolean
}

type LinkGerado = {
  id: string
  url: string
  expires_at: string | null
  telefone: string | null
  email: string | null
  nome: string | null
  escritorio?: string | null
}

type HistoricoItem = {
  id: string
  status: string
  created_at: string
  expires_at: string | null
}

type ChecklistItem = {
  id: string
  titulo: string
  ordem: number
  status: string
}

type EtapaItem = {
  id: string
  chave: string
  titulo: string
  status: string
  ordem: number
}

type RecadoItem = {
  id: string
  texto: string
  created_at: string
}

const STATUS_ROTULO: Record<string, string> = {
  ativo: 'Ativo',
  revogado: 'Revogado',
  expirado: 'Expirado',
}

const STATUS_COR: Record<string, string> = {
  ativo: '#22C55E',
  revogado: '#888',
  expirado: '#888',
}

type Aba = 'link' | 'checklist' | 'etapas' | 'recados'

/**
 * Bloco da ficha: gera link do Portal do Cliente, edita checklist/etapas/recados.
 */
export default function LinkPortalCliente({ clientId, isLight = false }: Props) {
  const [aberto, setAberto] = useState(false)
  const [aba, setAba] = useState<Aba>('link')
  const [gerando, setGerando] = useState(false)
  const [enviandoEmail, setEnviandoEmail] = useState(false)
  const [revogando, setRevogando] = useState(false)
  const [link, setLink] = useState<LinkGerado | null>(null)
  const [historico, setHistorico] = useState<HistoricoItem[]>([])
  const [checklist, setChecklist] = useState<ChecklistItem[]>([])
  const [etapas, setEtapas] = useState<EtapaItem[]>([])
  const [recados, setRecados] = useState<RecadoItem[]>([])
  const [novoItem, setNovoItem] = useState('')
  const [novoRecado, setNovoRecado] = useState('')
  const [feedback, setFeedback] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [copiado, setCopiado] = useState(false)
  const [carregandoAba, setCarregandoAba] = useState(false)

  const texto = isLight ? '#1E1E1E' : '#fff'
  const muted = '#888'

  useEffect(() => {
    if (!aberto) return
    void carregarHistorico()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, clientId])

  useEffect(() => {
    if (!aberto) return
    if (aba === 'checklist') void carregarChecklist()
    if (aba === 'etapas') void carregarEtapas()
    if (aba === 'recados') void carregarRecados()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aba, aberto, clientId])

  async function authHeaders(): Promise<HeadersInit> {
    const supabase = createBrowserClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    )
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    return token
      ? { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
      : { 'Content-Type': 'application/json' }
  }

  async function carregarHistorico() {
    try {
      const headers = await authHeaders()
      const res = await fetch(
        `/api/portal/links?client_id=${encodeURIComponent(clientId)}`,
        { headers, cache: 'no-store' },
      )
      if (!res.ok) return
      const data = await res.json()
      setHistorico(Array.isArray(data.links) ? data.links : [])
    } catch {
      /* silencioso */
    }
  }

  async function carregarChecklist() {
    setCarregandoAba(true)
    try {
      const headers = await authHeaders()
      const res = await fetch(
        `/api/portal/checklist?client_id=${encodeURIComponent(clientId)}`,
        { headers, cache: 'no-store' },
      )
      if (!res.ok) return
      const data = await res.json()
      setChecklist(Array.isArray(data.itens) ? data.itens : [])
    } finally {
      setCarregandoAba(false)
    }
  }

  async function carregarEtapas() {
    setCarregandoAba(true)
    try {
      const headers = await authHeaders()
      const res = await fetch(
        `/api/portal/etapas?client_id=${encodeURIComponent(clientId)}`,
        { headers, cache: 'no-store' },
      )
      if (!res.ok) return
      const data = await res.json()
      setEtapas(Array.isArray(data.etapas) ? data.etapas : [])
    } finally {
      setCarregandoAba(false)
    }
  }

  async function carregarRecados() {
    setCarregandoAba(true)
    try {
      const headers = await authHeaders()
      const res = await fetch(
        `/api/portal/recados?client_id=${encodeURIComponent(clientId)}`,
        { headers, cache: 'no-store' },
      )
      if (!res.ok) return
      const data = await res.json()
      setRecados(Array.isArray(data.recados) ? data.recados : [])
    } finally {
      setCarregandoAba(false)
    }
  }

  async function gerarLink(enviarEmail = false) {
    setGerando(true)
    setErro(null)
    setFeedback(null)
    try {
      const headers = await authHeaders()
      const res = await fetch('/api/portal/links', {
        method: 'POST',
        headers,
        body: JSON.stringify({ client_id: clientId, enviar_email: enviarEmail }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setErro(
          data.message ||
            'Não foi possível gerar o link. Verifique CPF/nascimento e permissões.',
        )
        return
      }
      setLink({
        id: data.id,
        url: data.url,
        expires_at: data.expires_at,
        telefone: data.telefone,
        email: data.email,
        nome: data.nome,
        escritorio: data.snapshot?.escritorio_nome || null,
      })
      setFeedback(
        enviarEmail && data.email_enviado
          ? 'Link gerado e e-mail enviado ao cliente.'
          : enviarEmail && data.email
            ? 'Link gerado. Não foi possível enviar o e-mail automaticamente.'
            : 'Link gerado. Copie e envie ao cliente.',
      )
      void carregarHistorico()
    } catch {
      setErro('Falha de rede ao gerar o link.')
    } finally {
      setGerando(false)
    }
  }

  async function copiar() {
    if (!link?.url) return
    try {
      await navigator.clipboard.writeText(link.url)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2000)
    } catch {
      setErro('Não foi possível copiar. Selecione o link manualmente.')
    }
  }

  async function enviarEmail() {
    if (!link?.url) return
    if (!link.email) {
      setErro('Cliente sem e-mail cadastrado.')
      return
    }
    setEnviandoEmail(true)
    setErro(null)
    try {
      const headers = await authHeaders()
      const res = await fetch('/api/portal/links/enviar-email', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          to: link.email,
          url: link.url,
          nome: link.nome,
          escritorio: link.escritorio,
        }),
      })
      if (!res.ok) {
        setErro('Não foi possível enviar o e-mail.')
        return
      }
      setFeedback('E-mail enviado ao cliente.')
    } catch {
      setErro('Falha de rede ao enviar e-mail.')
    } finally {
      setEnviandoEmail(false)
    }
  }

  async function revogar() {
    if (!link?.id || revogando) return
    setRevogando(true)
    setErro(null)
    try {
      const headers = await authHeaders()
      const res = await fetch(`/api/portal/links/${link.id}/revogar`, {
        method: 'POST',
        headers,
      })
      if (!res.ok) {
        setErro('Não foi possível revogar o link.')
        return
      }
      setLink(null)
      setFeedback('Link revogado. Gere um novo se precisar.')
      void carregarHistorico()
    } catch {
      setErro('Falha de rede ao revogar.')
    } finally {
      setRevogando(false)
    }
  }

  async function adicionarItem() {
    const titulo = novoItem.trim()
    if (!titulo) return
    const headers = await authHeaders()
    const res = await fetch('/api/portal/checklist', {
      method: 'POST',
      headers,
      body: JSON.stringify({ client_id: clientId, titulo }),
    })
    if (res.ok) {
      setNovoItem('')
      void carregarChecklist()
    }
  }

  async function removerItem(id: string) {
    const headers = await authHeaders()
    await fetch(
      `/api/portal/checklist?client_id=${encodeURIComponent(clientId)}&id=${encodeURIComponent(id)}`,
      { method: 'DELETE', headers },
    )
    void carregarChecklist()
  }

  async function setEtapaStatus(id: string, status: string) {
    const headers = await authHeaders()
    await fetch('/api/portal/etapas', {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ client_id: clientId, id, status }),
    })
    void carregarEtapas()
  }

  async function adicionarRecado() {
    const textoRecado = novoRecado.trim()
    if (!textoRecado) return
    const headers = await authHeaders()
    const res = await fetch('/api/portal/recados', {
      method: 'POST',
      headers,
      body: JSON.stringify({ client_id: clientId, texto: textoRecado }),
    })
    if (res.ok) {
      setNovoRecado('')
      void carregarRecados()
    }
  }

  async function removerRecado(id: string) {
    const headers = await authHeaders()
    await fetch(
      `/api/portal/recados?client_id=${encodeURIComponent(clientId)}&id=${encodeURIComponent(id)}`,
      { method: 'DELETE', headers },
    )
    void carregarRecados()
  }

  const abas: Array<{ id: Aba; label: string }> = [
    { id: 'link', label: 'Link' },
    { id: 'checklist', label: 'Documentos' },
    { id: 'etapas', label: 'Andamento' },
    { id: 'recados', label: 'Recados' },
  ]

  return (
    <div
      className="rounded-2xl p-5 mb-6"
      style={{
        background: isLight ? '#fff' : 'rgba(255,255,255,0.02)',
        border: '1px solid rgba(212,175,55,0.2)',
      }}
    >
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <h3 className="font-bold text-sm flex items-center gap-2" style={{ color: texto }}>
            <Link2 size={16} color="#D4AF37" />
            Portal do cliente
          </h3>
          <p className="text-xs mt-1 leading-relaxed" style={{ color: muted }}>
            Envie um link seguro para o cliente enviar documentos, ver o andamento e ler recados.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAberto((v) => !v)}
          className="text-xs px-3 py-1.5 rounded-lg shrink-0"
          style={{ border: '1px solid rgba(212,175,55,0.35)', color: '#D4AF37' }}
        >
          {aberto ? 'Fechar' : 'Abrir'}
        </button>
      </div>

      {aberto && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {abas.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setAba(a.id)}
                className="text-[11px] px-2.5 py-1 rounded-lg"
                style={{
                  color: aba === a.id ? '#D4AF37' : muted,
                  background: aba === a.id ? 'rgba(212,175,55,0.12)' : 'transparent',
                  border: `1px solid ${aba === a.id ? 'rgba(212,175,55,0.35)' : 'transparent'}`,
                }}
              >
                {a.label}
              </button>
            ))}
          </div>

          {aba === 'link' && (
            <>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={gerando}
                  onClick={() => void gerarLink(false)}
                  className="btn-gold px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  {gerando ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <Link2 size={13} />
                  )}
                  {gerando ? 'Gerando…' : link ? 'Regenerar link' : 'Enviar link ao cliente'}
                </button>
                <button
                  type="button"
                  disabled={gerando}
                  onClick={() => void gerarLink(true)}
                  className="px-4 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
                  style={{ border: '1px solid rgba(255,255,255,0.12)', color: muted }}
                >
                  <Mail size={13} />
                  Gerar e enviar e-mail
                </button>
              </div>

              {link && (
                <div
                  className="rounded-xl p-3 space-y-3"
                  style={{
                    background: isLight ? '#F8F8F8' : 'rgba(0,0,0,0.25)',
                    border: '1px solid rgba(255,255,255,0.06)',
                  }}
                >
                  <div className="text-[10px] uppercase tracking-wider" style={{ color: muted }}>
                    Link público (mostre só uma vez — o token não fica salvo)
                  </div>
                  <div className="flex gap-2 items-stretch">
                    <input
                      readOnly
                      value={link.url}
                      className="flex-1 min-w-0 px-3 text-xs rounded-lg"
                      style={{
                        height: 38,
                        background: isLight ? '#fff' : 'rgba(255,255,255,0.04)',
                        border: '1px solid rgba(255,255,255,0.1)',
                        color: texto,
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => void copiar()}
                      className="px-3 rounded-lg text-xs flex items-center gap-1"
                      style={{ border: '1px solid rgba(212,175,55,0.3)', color: '#D4AF37' }}
                    >
                      {copiado ? <Check size={13} /> : <Copy size={13} />}
                      {copiado ? 'Copiado' : 'Copiar'}
                    </button>
                  </div>
                  {link.expires_at && (
                    <p className="text-[11px]" style={{ color: muted }}>
                      Expira em {new Date(link.expires_at).toLocaleString('pt-BR')}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={enviandoEmail}
                      onClick={() => void enviarEmail()}
                      className="px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
                      style={{ border: '1px solid rgba(255,255,255,0.12)', color: muted }}
                    >
                      <Mail size={13} /> {enviandoEmail ? 'Enviando…' : 'Enviar e-mail'}
                    </button>
                    <button
                      type="button"
                      disabled={revogando}
                      onClick={() => void revogar()}
                      className="px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
                      style={{ border: '1px solid rgba(239,68,68,0.3)', color: '#FCA5A5' }}
                    >
                      <ShieldOff size={13} /> {revogando ? 'Revogando…' : 'Revogar'}
                    </button>
                  </div>
                </div>
              )}

              {feedback && (
                <p className="text-xs" style={{ color: '#86EFAC' }}>{feedback}</p>
              )}
              {erro && (
                <p className="text-xs" style={{ color: '#FCA5A5' }}>{erro}</p>
              )}

              {historico.length > 0 && (
                <div className="pt-2">
                  <div className="text-[10px] uppercase tracking-wider mb-2" style={{ color: muted }}>
                    Histórico recente
                  </div>
                  <ul className="space-y-1.5">
                    {historico.map((h) => (
                      <li
                        key={h.id}
                        className="flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-lg"
                        style={{ background: isLight ? '#F8F8F8' : 'rgba(255,255,255,0.02)' }}
                      >
                        <span style={{ color: muted }}>
                          {new Date(h.created_at).toLocaleString('pt-BR')}
                        </span>
                        <span
                          className="font-bold text-[10px] px-2 py-0.5 rounded-full"
                          style={{
                            color: STATUS_COR[h.status] || muted,
                            background: `${STATUS_COR[h.status] || muted}18`,
                          }}
                        >
                          {STATUS_ROTULO[h.status] || h.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}

          {aba === 'checklist' && (
            <div className="space-y-2">
              {carregandoAba && (
                <Loader2 size={16} className="animate-spin" style={{ color: '#D4AF37' }} />
              )}
              <ul className="space-y-1.5">
                {checklist.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2 text-xs px-2.5 py-2 rounded-lg"
                    style={{ background: isLight ? '#F8F8F8' : 'rgba(255,255,255,0.02)' }}
                  >
                    <span style={{ color: texto }}>
                      {item.titulo}
                      <span className="ml-2 text-[10px]" style={{ color: muted }}>
                        {item.status}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void removerItem(item.id)}
                      className="p-1 rounded"
                      style={{ color: '#FCA5A5' }}
                      title="Remover"
                    >
                      <Trash2 size={13} />
                    </button>
                  </li>
                ))}
              </ul>
              <div className="flex gap-2">
                <input
                  value={novoItem}
                  onChange={(e) => setNovoItem(e.target.value)}
                  placeholder="Novo documento…"
                  className="flex-1 px-3 py-2 rounded-lg text-xs"
                  style={{
                    background: isLight ? '#fff' : 'rgba(255,255,255,0.04)',
                    border: '1px solid rgba(255,255,255,0.1)',
                    color: texto,
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void adicionarItem()
                  }}
                />
                <button
                  type="button"
                  onClick={() => void adicionarItem()}
                  className="px-3 rounded-lg text-xs flex items-center gap-1"
                  style={{ border: '1px solid rgba(212,175,55,0.3)', color: '#D4AF37' }}
                >
                  <Plus size={13} /> Add
                </button>
              </div>
            </div>
          )}

          {aba === 'etapas' && (
            <div className="space-y-2">
              {carregandoAba && (
                <Loader2 size={16} className="animate-spin" style={{ color: '#D4AF37' }} />
              )}
              <ul className="space-y-1.5">
                {etapas.map((e) => (
                  <li
                    key={e.id}
                    className="flex items-center justify-between gap-2 text-xs px-2.5 py-2 rounded-lg"
                    style={{ background: isLight ? '#F8F8F8' : 'rgba(255,255,255,0.02)' }}
                  >
                    <span style={{ color: texto }}>{e.titulo}</span>
                    <select
                      value={e.status}
                      onChange={(ev) => void setEtapaStatus(e.id, ev.target.value)}
                      className="text-[11px] rounded px-2 py-1"
                      style={{
                        background: isLight ? '#fff' : '#111',
                        color: texto,
                        border: '1px solid rgba(255,255,255,0.12)',
                      }}
                    >
                      <option value="pendente">Pendente</option>
                      <option value="atual">Atual</option>
                      <option value="concluida">Concluída</option>
                    </select>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {aba === 'recados' && (
            <div className="space-y-2">
              {carregandoAba && (
                <Loader2 size={16} className="animate-spin" style={{ color: '#D4AF37' }} />
              )}
              <ul className="space-y-1.5">
                {recados.map((r) => (
                  <li
                    key={r.id}
                    className="flex items-start justify-between gap-2 text-xs px-2.5 py-2 rounded-lg"
                    style={{ background: isLight ? '#F8F8F8' : 'rgba(255,255,255,0.02)' }}
                  >
                    <div>
                      <p style={{ color: texto }}>{r.texto}</p>
                      <p className="text-[10px] mt-0.5" style={{ color: muted }}>
                        {new Date(r.created_at).toLocaleString('pt-BR')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void removerRecado(r.id)}
                      className="p-1 rounded shrink-0"
                      style={{ color: '#FCA5A5' }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </li>
                ))}
              </ul>
              <div className="flex gap-2">
                <input
                  value={novoRecado}
                  onChange={(e) => setNovoRecado(e.target.value)}
                  placeholder="Recado curto para o cliente…"
                  maxLength={500}
                  className="flex-1 px-3 py-2 rounded-lg text-xs"
                  style={{
                    background: isLight ? '#fff' : 'rgba(255,255,255,0.04)',
                    border: '1px solid rgba(255,255,255,0.1)',
                    color: texto,
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void adicionarRecado()
                  }}
                />
                <button
                  type="button"
                  onClick={() => void adicionarRecado()}
                  className="px-3 rounded-lg text-xs flex items-center gap-1"
                  style={{ border: '1px solid rgba(212,175,55,0.3)', color: '#D4AF37' }}
                >
                  <Plus size={13} /> Enviar
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
