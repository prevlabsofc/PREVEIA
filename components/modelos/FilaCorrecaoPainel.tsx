'use client'

import { useCallback, useEffect, useState } from 'react'
import { Check, Loader2, RefreshCw, X } from 'lucide-react'
import { createBrowserClient } from '@supabase/ssr'
import { GlassCard } from '@/components/GlassCard'
import type { Database } from '@/lib/supabase/database.types'
import type { SugestaoCorrecaoModelo } from '@/lib/modelos-correcao/tipos'
import {
  LABEL_ESCOPO_CORRECAO,
  LABEL_ORIGEM_CORRECAO,
} from '@/lib/modelos-correcao/tipos'

const supabase = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

type Props = {
  /** marple = admin; escritorio = dono do office */
  escopo: 'marple' | 'escritorio'
  isLight?: boolean
  titulo?: string
}

export function FilaCorrecaoPainel({
  escopo,
  isLight = false,
  titulo,
}: Props) {
  const [itens, setItens] = useState<SugestaoCorrecaoModelo[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [toast, setToast] = useState('')
  const [migrationPendente, setMigrationPendente] = useState(false)
  const [motivoRejeicao, setMotivoRejeicao] = useState<Record<string, string>>({})

  const corTexto = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  const painelBg = isLight ? '#F7F7F7' : 'rgba(0,0,0,0.35)'
  const borda = isLight ? '1px solid #E8E8E8' : '1px solid rgba(255,255,255,0.08)'

  async function tokenAuth() {
    const {
      data: { session },
    } = await supabase.auth.getSession()
    return session?.access_token
  }

  const carregar = useCallback(async () => {
    setLoading(true)
    try {
      const token = await tokenAuth()
      if (!token) {
        setItens([])
        return
      }
      const res = await fetch(
        `/api/modelos-correcao?escopo=${escopo}&status=pendente`,
        { headers: { Authorization: `Bearer ${token}` } },
      )
      const json = (await res.json()) as {
        itens?: SugestaoCorrecaoModelo[]
        migrationPendente?: boolean
        error?: string
      }
      if (json.migrationPendente) {
        setMigrationPendente(true)
        setItens([])
        return
      }
      if (!res.ok) {
        setToast(json.error || 'Sem permissão ou falha ao carregar')
        setItens([])
        return
      }
      setMigrationPendente(false)
      setItens(json.itens || [])
    } catch {
      setItens([])
    } finally {
      setLoading(false)
    }
  }, [escopo])

  useEffect(() => {
    void carregar()
  }, [carregar])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 3200)
    return () => clearTimeout(t)
  }, [toast])

  async function decidir(id: string, decisao: 'aprovar' | 'rejeitar') {
    setBusyId(id)
    try {
      const token = await tokenAuth()
      if (!token) throw new Error('Sessão expirada')
      const res = await fetch(`/api/modelos-correcao/${id}/decidir`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          decisao,
          motivo: motivoRejeicao[id] || null,
        }),
      })
      const json = (await res.json()) as { error?: string; versao?: number }
      if (!res.ok) throw new Error(json.error || 'Falha')
      setToast(
        decisao === 'aprovar'
          ? `Aprovado — nova versão ${json.versao ?? ''} registrada.`
          : 'Sugestão rejeitada.',
      )
      setItens((prev) => prev.filter((x) => x.id !== id))
    } catch (e: unknown) {
      setToast(e instanceof Error ? e.message : 'Erro ao decidir')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h3 className="text-base font-bold" style={{ color: corTexto }}>
            {titulo ||
              (escopo === 'marple'
                ? 'Fila de correção — modelos Marple'
                : 'Fila de correção — modelos do escritório')}
          </h3>
          <p className="text-xs mt-1" style={{ color: muted }}>
            Aprovar gera nova versão com data “revisado em”. O modelo nunca muda sozinho.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void carregar()}
          className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg font-medium"
          style={{ border: borda, color: corTexto }}
        >
          <RefreshCw size={14} /> Atualizar
        </button>
      </div>

      {toast ? (
        <p className="text-xs" style={{ color: '#D4AF37' }}>
          {toast}
        </p>
      ) : null}

      {migrationPendente ? (
        <GlassCard className="p-4">
          <p className="text-sm" style={{ color: muted }}>
            Migration da fila ainda não aplicada no Supabase. Cole{' '}
            <code className="text-xs">_COPIAR_NO_SUPABASE_20261219_N_fila_correcao_modelos.sql</code>{' '}
            no SQL Editor.
          </p>
        </GlassCard>
      ) : null}

      {loading ? (
        <div className="flex items-center gap-2 text-sm" style={{ color: muted }}>
          <Loader2 size={16} className="animate-spin" /> Carregando fila…
        </div>
      ) : itens.length === 0 && !migrationPendente ? (
        <p className="text-sm" style={{ color: muted }}>
          Nenhuma sugestão pendente.
        </p>
      ) : (
        <ul className="space-y-3">
          {itens.map((item) => (
            <li key={item.id}>
              <GlassCard className="p-4 space-y-3">
                <div className="flex flex-wrap gap-2 text-[11px]" style={{ color: muted }}>
                  <span>{LABEL_ESCOPO_CORRECAO[item.escopo]}</span>
                  <span>·</span>
                  <span>{LABEL_ORIGEM_CORRECAO[item.origem]}</span>
                  <span>·</span>
                  <span className="font-medium" style={{ color: corTexto }}>
                    {item.modelo_nome || item.modelo_ref}
                  </span>
                </div>

                <div className="grid md:grid-cols-2 gap-3">
                  <div
                    className="rounded-lg p-3 text-xs leading-relaxed"
                    style={{ background: painelBg, border: borda, color: muted }}
                  >
                    <div className="font-semibold mb-1" style={{ color: '#f87171' }}>
                      Antes
                    </div>
                    <pre className="whitespace-pre-wrap font-sans">{item.trecho_atual}</pre>
                  </div>
                  <div
                    className="rounded-lg p-3 text-xs leading-relaxed"
                    style={{ background: painelBg, border: borda, color: muted }}
                  >
                    <div className="font-semibold mb-1" style={{ color: '#34d399' }}>
                      Depois
                    </div>
                    <pre className="whitespace-pre-wrap font-sans">{item.trecho_sugerido}</pre>
                  </div>
                </div>

                <p className="text-sm" style={{ color: corTexto }}>
                  {item.motivo}
                </p>

                {(item.fonte_citacao || item.fonte_id) && (
                  <div
                    className="text-xs rounded-lg px-3 py-2"
                    style={{ border: borda, color: muted }}
                  >
                    <span className="font-semibold" style={{ color: '#D4AF37' }}>
                      Fonte:{' '}
                    </span>
                    {item.fonte_citacao || item.fonte_id}
                    {item.fonte_descricao ? ` — ${item.fonte_descricao}` : ''}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => void decidir(item.id, 'aprovar')}
                    className="btn-gold inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold disabled:opacity-50"
                  >
                    {busyId === item.id ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Check size={14} />
                    )}
                    Aprovar
                  </button>
                  <input
                    type="text"
                    placeholder="Motivo da rejeição (opcional)"
                    value={motivoRejeicao[item.id] || ''}
                    onChange={(e) =>
                      setMotivoRejeicao((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                    className="input-glass text-xs px-2 py-1.5 rounded-lg flex-1 min-w-[160px]"
                  />
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => void decidir(item.id, 'rejeitar')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium disabled:opacity-50"
                    style={{ border: borda, color: muted }}
                  >
                    <X size={14} /> Rejeitar
                  </button>
                </div>
              </GlassCard>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
