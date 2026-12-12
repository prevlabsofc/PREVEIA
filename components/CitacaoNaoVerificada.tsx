'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Loader2, Search, X } from 'lucide-react'
import type { BaseJuridicaItem, CitacaoVerificacao } from '@/lib/base-juridica'

export const TEXTO_CITACAO_NAO_VERIFICADA =
  'Não encontrei esta citação na base verificada. Pode estar desatualizada ou incorreta.'

type Props = {
  text: string
  documentId?: string | null
  isLight?: boolean
  className?: string
  /** Aplica texto modificado (remover / substituir) — texto completo. */
  onTextChange?: (next: string) => void
  /**
   * Alternativa para editores HTML: substitui a 1ª ocorrência de `from` por `to`
   * no conteúdo-fonte (ex.: HTML TipTap), sem reconstruir o documento.
   */
  onReplaceCitation?: (from: string, to: string) => void
  /** Debounce ms antes de verificar (default 800). */
  debounceMs?: number
}

type Pending = CitacaoVerificacao & { dismissed?: boolean }

export function CitacaoNaoVerificada({
  text,
  documentId = null,
  isLight = false,
  className = '',
  onTextChange,
  onReplaceCitation,
  debounceMs = 800,
}: Props) {
  const canMutate = Boolean(onTextChange || onReplaceCitation)
  const [loading, setLoading] = useState(false)
  const [pending, setPending] = useState<Pending[]>([])
  const [active, setActive] = useState<Pending | null>(null)
  const [buscaSub, setBuscaSub] = useState('')
  const [sugestoes, setSugestoes] = useState<BaseJuridicaItem[]>([])
  const [buscando, setBuscando] = useState(false)
  const [busy, setBusy] = useState(false)

  const amareloBg = 'rgba(245,158,11,0.12)'
  const amareloBorder = 'rgba(245,158,11,0.35)'
  const amareloText = isLight ? '#B45309' : '#F59E0B'
  const muted = isLight ? '#5E5E5E' : '#888'

  const verificar = useCallback(async (t: string) => {
    if (!t || t.length < 8) {
      setPending([])
      return
    }
    setLoading(true)
    try {
      const res = await fetch('/api/base-juridica/verificar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texto: t }),
      })
      const data = await res.json()
      const nao: CitacaoVerificacao[] = data.naoVerificadas || []
      setPending((prev) => {
        const dismissed = new Set(
          prev.filter((p) => p.dismissed).map((p) => p.identificadorNorm),
        )
        return nao
          .filter((c) => !dismissed.has(c.identificadorNorm))
          .map((c) => ({ ...c, dismissed: false }))
      })
    } catch {
      /* soft-fail se tabela ainda não migrada */
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const h = window.setTimeout(() => {
      void verificar(text)
    }, debounceMs)
    return () => window.clearTimeout(h)
  }, [text, debounceMs, verificar])

  const visiveis = useMemo(
    () => pending.filter((p) => !p.dismissed),
    [pending],
  )

  async function registrar(
    citacao: string,
    decisao: 'manter' | 'remover' | 'substituir',
    sub?: { identificador?: string; itemId?: string },
  ) {
    try {
      await fetch('/api/base-juridica/decisao', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          document_id: documentId,
          citacao,
          decisao,
          substituicao_identificador: sub?.identificador || null,
          substituicao_item_id: sub?.itemId || null,
        }),
      })
    } catch {
      /* não bloqueia UX */
    }
  }

  function marcarDismissed(c: Pending) {
    setPending((prev) =>
      prev.map((p) =>
        p.identificadorNorm === c.identificadorNorm && p.index === c.index
          ? { ...p, dismissed: true }
          : p,
      ),
    )
  }

  async function onManter(c: Pending) {
    setBusy(true)
    await registrar(c.texto, 'manter')
    marcarDismissed(c)
    setActive(null)
    setBusy(false)
  }

  async function onRemover(c: Pending) {
    setBusy(true)
    await registrar(c.texto, 'remover')
    if (c.texto) {
      if (onReplaceCitation) {
        onReplaceCitation(c.texto, '')
      } else if (onTextChange) {
        const before = text.slice(0, c.index)
        const after = text.slice(c.index + c.length)
        onTextChange((before + after).replace(/\s{2,}/g, ' '))
      }
    }
    marcarDismissed(c)
    setActive(null)
    setBusy(false)
  }

  async function abrirSubstituir(c: Pending) {
    setActive(c)
    setBuscaSub(c.identificador || c.texto)
    setSugestoes([])
    setBuscando(true)
    try {
      const res = await fetch(
        `/api/base-juridica?q=${encodeURIComponent(c.identificador || c.texto)}&status=vigente`,
      )
      const data = await res.json()
      setSugestoes(data.itens || [])
    } catch {
      setSugestoes([])
    } finally {
      setBuscando(false)
    }
  }

  async function buscarSugestoes() {
    setBuscando(true)
    try {
      const res = await fetch(
        `/api/base-juridica?q=${encodeURIComponent(buscaSub)}&status=vigente`,
      )
      const data = await res.json()
      setSugestoes(data.itens || [])
    } catch {
      setSugestoes([])
    } finally {
      setBuscando(false)
    }
  }

  async function aplicarSubstituicao(c: Pending, item: BaseJuridicaItem) {
    setBusy(true)
    await registrar(c.texto, 'substituir', {
      identificador: item.identificador,
      itemId: item.id,
    })
    if (c.texto) {
      if (onReplaceCitation) {
        onReplaceCitation(c.texto, item.identificador)
      } else if (onTextChange) {
        const before = text.slice(0, c.index)
        const after = text.slice(c.index + c.length)
        onTextChange(before + item.identificador + after)
      }
    }
    marcarDismissed(c)
    setActive(null)
    setBusy(false)
  }

  if (visiveis.length === 0 && !loading) return null

  return (
    <div className={`space-y-2 ${className}`}>
      {loading && visiveis.length === 0 ? (
        <div
          className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[10px]"
          style={{ color: muted }}
        >
          <Loader2 size={12} className="animate-spin" /> Verificando citações…
        </div>
      ) : null}

      {visiveis.slice(0, 8).map((c) => (
        <div
          key={`${c.identificadorNorm}-${c.index}`}
          className="rounded-lg px-3 py-2 text-xs"
          style={{
            background: amareloBg,
            border: `1px solid ${amareloBorder}`,
            color: amareloText,
          }}
          role="alert"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div
                className="inline rounded px-1 font-medium"
                style={{ background: 'rgba(245,158,11,0.25)' }}
              >
                {c.texto}
              </div>
              <p className="leading-snug">{TEXTO_CITACAO_NAO_VERIFICADA}</p>
              <p className="text-[11px]" style={{ color: muted }}>
                Deseja manter e prosseguir mesmo assim?
              </p>
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onManter(c)}
                  className="rounded-md px-2 py-1 text-[11px] font-medium disabled:opacity-50"
                  style={{
                    background: 'rgba(245,158,11,0.2)',
                    color: amareloText,
                  }}
                >
                  Manter
                </button>
                <button
                  type="button"
                  disabled={busy || !canMutate}
                  onClick={() => void onRemover(c)}
                  className="rounded-md px-2 py-1 text-[11px] font-medium disabled:opacity-50"
                  style={{
                    background: isLight ? '#fff' : 'rgba(0,0,0,0.25)',
                    color: muted,
                    border: `1px solid ${amareloBorder}`,
                  }}
                >
                  Remover
                </button>
                <button
                  type="button"
                  disabled={busy || !canMutate}
                  onClick={() => void abrirSubstituir(c)}
                  className="rounded-md px-2 py-1 text-[11px] font-medium disabled:opacity-50"
                  style={{
                    background: isLight ? '#fff' : 'rgba(0,0,0,0.25)',
                    color: muted,
                    border: `1px solid ${amareloBorder}`,
                  }}
                >
                  Substituir por citação verificada
                </button>
              </div>
            </div>
          </div>
        </div>
      ))}

      {active ? (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.55)' }}
          role="dialog"
          aria-modal="true"
          aria-label="Substituir citação"
        >
          <div
            className="w-full max-w-md rounded-xl p-4 shadow-xl"
            style={{
              background: isLight ? '#fff' : '#161616',
              border: '1px solid rgba(212,175,55,0.25)',
            }}
          >
            <div className="flex items-center justify-between mb-3">
              <h3
                className="text-sm font-bold"
                style={{ color: isLight ? '#1E1E1E' : '#eee' }}
              >
                Buscar na base verificada
              </h3>
              <button
                type="button"
                onClick={() => setActive(null)}
                aria-label="Fechar"
                style={{ color: muted }}
              >
                <X size={16} />
              </button>
            </div>
            <p className="text-[11px] mb-2" style={{ color: muted }}>
              Substituindo: <strong style={{ color: amareloText }}>{active.texto}</strong>
            </p>
            <div className="flex gap-2 mb-3">
              <input
                className="input-glass flex-1 px-3 text-sm"
                value={buscaSub}
                onChange={(e) => setBuscaSub(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void buscarSugestoes()
                }}
                placeholder="Buscar vigente…"
              />
              <button
                type="button"
                onClick={() => void buscarSugestoes()}
                className="rounded-lg px-3"
                style={{ color: '#D4AF37' }}
                aria-label="Buscar"
              >
                <Search size={16} />
              </button>
            </div>
            {buscando ? (
              <div className="flex justify-center py-6">
                <Loader2 className="animate-spin" style={{ color: muted }} />
              </div>
            ) : sugestoes.length === 0 ? (
              <p className="text-xs py-4" style={{ color: muted }}>
                Nenhum item vigente encontrado. Cadastre na base (painel Admin) e revise.
              </p>
            ) : (
              <ul className="max-h-56 overflow-y-auto space-y-1">
                {sugestoes.map((it) => (
                  <li key={it.id}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void aplicarSubstituicao(active, it)}
                      className="w-full text-left rounded-lg px-3 py-2 text-xs hover:bg-[rgba(212,175,55,0.08)]"
                      style={{ color: isLight ? '#1E1E1E' : '#ddd' }}
                    >
                      <div className="font-medium">{it.identificador}</div>
                      {it.ementa ? (
                        <div className="truncate mt-0.5" style={{ color: muted }}>
                          {it.ementa}
                        </div>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </div>
  )
}
