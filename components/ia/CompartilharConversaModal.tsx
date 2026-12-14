'use client'

import { useCallback, useEffect, useState } from 'react'
import { Check, Copy, Loader2, Trash2, UserPlus } from 'lucide-react'
import { MarpleModal } from '@/components/ui/MarpleModalPortal'
import { showToast } from '@/lib/ui/toast'

type PapelShare = 'visualizador' | 'editor'

type PessoaAcesso = {
  usuario_id: string
  papel: 'dono' | PapelShare
  nome: string
  email: string | null
  selfie_url: string | null
  compartilhamento_id: string | null
}

type PedidoAcesso = {
  id: string
  usuario_id: string
  nome: string | null
  email: string | null
  criado_em: string
}

type BuscaItem = {
  id: string
  name: string | null
  email: string | null
  selfie_url: string | null
  mesmo_escritorio: boolean
}

type Props = {
  open: boolean
  onClose: () => void
  conversaId: string
  isLight?: boolean
  podeGerenciar: boolean
}

export function CompartilharConversaModal({
  open,
  onClose,
  conversaId,
  isLight = false,
  podeGerenciar,
}: Props) {
  const [loading, setLoading] = useState(true)
  const [pessoas, setPessoas] = useState<PessoaAcesso[]>([])
  const [pedidos, setPedidos] = useState<PedidoAcesso[]>([])
  const [q, setQ] = useState('')
  const [busca, setBusca] = useState<BuscaItem[]>([])
  const [buscando, setBuscando] = useState(false)
  const [papelNovo, setPapelNovo] = useState<PapelShare>('visualizador')
  const [pendingOutro, setPendingOutro] = useState<BuscaItem | null>(null)
  const [copiado, setCopiado] = useState(false)
  const [saving, setSaving] = useState(false)

  const carregar = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/ia-conversas/${conversaId}/compartilhar`, {
        cache: 'no-store',
      })
      if (!res.ok) throw new Error('falha')
      const data = (await res.json()) as {
        pessoas: PessoaAcesso[]
        pedidos: PedidoAcesso[]
      }
      setPessoas(data.pessoas || [])
      setPedidos(data.pedidos || [])
    } catch {
      showToast('Não foi possível carregar os acessos.', 'erro')
    } finally {
      setLoading(false)
    }
  }, [conversaId])

  useEffect(() => {
    if (open) void carregar()
  }, [open, carregar])

  useEffect(() => {
    if (!open || q.trim().length < 2) {
      setBusca([])
      return
    }
    let cancelled = false
    const t = setTimeout(() => {
      setBuscando(true)
      void fetch(`/api/ia-conversas/buscar-usuarios?q=${encodeURIComponent(q.trim())}`)
        .then((r) => r.json())
        .then((data: { items?: BuscaItem[] }) => {
          if (!cancelled) setBusca(data.items || [])
        })
        .catch(() => {
          if (!cancelled) setBusca([])
        })
        .finally(() => {
          if (!cancelled) setBuscando(false)
        })
    }, 250)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
  }, [q, open])

  async function copiarLink() {
    const url = `${window.location.origin}/ia/c/${conversaId}`
    try {
      await navigator.clipboard.writeText(url)
      setCopiado(true)
      showToast('Link copiado.', 'ok')
      setTimeout(() => setCopiado(false), 2000)
    } catch {
      showToast('Não foi possível copiar o link.', 'erro')
    }
  }

  async function adicionar(user: BuscaItem, confirmarOutroEscritorio = false) {
    if (!podeGerenciar) return
    setSaving(true)
    try {
      const res = await fetch(`/api/ia-conversas/${conversaId}/compartilhar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          usuarioId: user.id,
          papel: papelNovo,
          confirmarOutroEscritorio,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as {
        error?: string
        message?: string
      }
      if (res.status === 409 && data.error === 'outro_escritorio') {
        setPendingOutro(user)
        return
      }
      if (!res.ok) {
        showToast(data.message || 'Falha ao compartilhar.', 'erro')
        return
      }
      setQ('')
      setBusca([])
      setPendingOutro(null)
      showToast('Acesso concedido.', 'ok')
      await carregar()
    } finally {
      setSaving(false)
    }
  }

  async function alterarPapel(usuarioId: string, papel: PapelShare) {
    setSaving(true)
    try {
      const res = await fetch(`/api/ia-conversas/${conversaId}/compartilhar`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usuarioId, papel }),
      })
      if (!res.ok) {
        showToast('Não foi possível alterar o papel.', 'erro')
        return
      }
      await carregar()
    } finally {
      setSaving(false)
    }
  }

  async function remover(usuarioId: string) {
    setSaving(true)
    try {
      const res = await fetch(`/api/ia-conversas/${conversaId}/compartilhar`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usuarioId }),
      })
      if (!res.ok) {
        showToast('Não foi possível remover o acesso.', 'erro')
        return
      }
      showToast('Acesso removido.', 'ok')
      await carregar()
    } finally {
      setSaving(false)
    }
  }

  async function resolverPedido(
    pedido: PedidoAcesso,
    acao: 'aprovar' | 'recusar',
    papel: PapelShare = 'visualizador',
  ) {
    setSaving(true)
    try {
      const res = await fetch(`/api/ia-conversas/${conversaId}/pedir-acesso`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pedidoId: pedido.id, acao, papel }),
      })
      if (!res.ok) {
        showToast('Não foi possível resolver o pedido.', 'erro')
        return
      }
      await carregar()
    } finally {
      setSaving(false)
    }
  }

  return (
    <MarpleModal
      open={open}
      onClose={onClose}
      title="Compartilhar conversa"
      maxWidthClass="max-w-lg"
      isLight={isLight}
    >
      <div className="flex flex-col gap-4 text-sm">
        <button
          type="button"
          onClick={() => void copiarLink()}
          className="flex items-center justify-center gap-2 h-10 rounded-xl border text-sm font-medium"
          style={{
            borderColor: 'rgba(212,175,55,0.35)',
            color: '#D4AF37',
          }}
        >
          {copiado ? <Check size={16} /> : <Copy size={16} />}
          {copiado ? 'Link copiado' : 'Copiar link'}
        </button>

        {podeGerenciar && (
          <div className="flex flex-col gap-2">
            <label className="text-xs opacity-70">Adicionar pessoas (cadastradas)</label>
            <div className="flex gap-2">
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Nome ou e-mail"
                className="flex-1 h-10 px-3 rounded-xl border bg-transparent"
                style={{ borderColor: isLight ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.12)' }}
              />
              <select
                value={papelNovo}
                onChange={(e) => setPapelNovo(e.target.value as PapelShare)}
                className="h-10 px-2 rounded-xl border bg-transparent"
                style={{ borderColor: isLight ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.12)' }}
                aria-label="Papel"
              >
                <option value="visualizador">Visualizador</option>
                <option value="editor">Editor</option>
              </select>
            </div>
            {buscando && (
              <div className="flex items-center gap-2 text-xs opacity-60">
                <Loader2 size={12} className="animate-spin" /> Buscando…
              </div>
            )}
            {busca.length > 0 && (
              <ul className="rounded-xl border overflow-hidden" style={{ borderColor: isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)' }}>
                {busca.map((u) => (
                  <li key={u.id}>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void adicionar(u)}
                      className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-[rgba(212,175,55,0.08)]"
                    >
                      <UserPlus size={14} className="opacity-50" />
                      <span className="flex-1 min-w-0 truncate">
                        {u.name || u.email || 'Usuário'}
                        {u.email ? (
                          <span className="opacity-50 text-xs"> · {u.email}</span>
                        ) : null}
                      </span>
                      {u.mesmo_escritorio ? (
                        <span className="text-[10px] uppercase tracking-wide opacity-50">escritório</span>
                      ) : (
                        <span className="text-[10px] uppercase tracking-wide text-amber-600">outro</span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {pendingOutro && (
          <div
            className="rounded-xl p-3 text-sm"
            style={{
              background: isLight ? 'rgba(212,175,55,0.08)' : 'rgba(212,175,55,0.12)',
              border: '1px solid rgba(212,175,55,0.35)',
            }}
          >
            <p className="mb-3">
              Esta conversa pode conter dados de clientes (dados sensíveis, LGPD). Confirma
              compartilhar com <strong>{pendingOutro.name || pendingOutro.email}</strong> de
              outro escritório?
            </p>
            <div className="flex gap-2 justify-end">
              <button type="button" className="px-3 h-9 rounded-lg opacity-70" onClick={() => setPendingOutro(null)}>
                Cancelar
              </button>
              <button
                type="button"
                className="btn-gold px-3 h-9 rounded-lg"
                disabled={saving}
                onClick={() => void adicionar(pendingOutro, true)}
              >
                Confirmar
              </button>
            </div>
          </div>
        )}

        {podeGerenciar && pedidos.length > 0 && (
          <div className="flex flex-col gap-2">
            <div className="text-xs font-medium opacity-70">Pedidos de acesso</div>
            {pedidos.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2"
                style={{ borderColor: isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)' }}
              >
                <span className="flex-1 min-w-0 truncate">{p.nome || p.email || 'Usuário'}</span>
                <button
                  type="button"
                  className="text-xs px-2 h-8 rounded-lg border"
                  disabled={saving}
                  onClick={() => void resolverPedido(p, 'aprovar', 'visualizador')}
                >
                  Aprovar (visualizador)
                </button>
                <button
                  type="button"
                  className="text-xs px-2 h-8 rounded-lg border"
                  disabled={saving}
                  onClick={() => void resolverPedido(p, 'aprovar', 'editor')}
                >
                  Aprovar (editor)
                </button>
                <button
                  type="button"
                  className="text-xs px-2 h-8 rounded-lg opacity-60"
                  disabled={saving}
                  onClick={() => void resolverPedido(p, 'recusar')}
                >
                  Recusar
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-2">
          <div className="text-xs font-medium opacity-70">Quem tem acesso</div>
          {loading ? (
            <div className="flex items-center gap-2 py-4 opacity-60">
              <Loader2 size={14} className="animate-spin" /> Carregando…
            </div>
          ) : (
            pessoas.map((p) => (
              <div
                key={p.usuario_id}
                className="flex items-center gap-2 rounded-xl border px-3 py-2"
                style={{ borderColor: isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)' }}
              >
                <div className="flex-1 min-w-0">
                  <div className="truncate font-medium">{p.nome}</div>
                  {p.email ? <div className="truncate text-xs opacity-50">{p.email}</div> : null}
                </div>
                {p.papel === 'dono' ? (
                  <span className="text-xs opacity-60">Dono</span>
                ) : podeGerenciar ? (
                  <>
                    <select
                      value={p.papel}
                      disabled={saving}
                      onChange={(e) =>
                        void alterarPapel(p.usuario_id, e.target.value as PapelShare)
                      }
                      className="h-8 text-xs rounded-lg border bg-transparent px-1"
                      style={{ borderColor: isLight ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.12)' }}
                    >
                      <option value="visualizador">Visualizador</option>
                      <option value="editor">Editor</option>
                    </select>
                    <button
                      type="button"
                      aria-label="Remover acesso"
                      disabled={saving}
                      onClick={() => void remover(p.usuario_id)}
                      className="w-8 h-8 flex items-center justify-center rounded-lg opacity-60 hover:opacity-100"
                    >
                      <Trash2 size={14} />
                    </button>
                  </>
                ) : (
                  <span className="text-xs opacity-60 capitalize">{p.papel}</span>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </MarpleModal>
  )
}
