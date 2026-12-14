'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { X } from 'lucide-react'
import {
  atalhosDestaque,
  atalhosPorGrupo,
  type ChatAtalho,
} from '@/lib/chat-atalhos'
import { ChatAtalhoIconeView } from '@/components/ia/ChatAtalhoIcone'
import { useEscapeKey } from '@/lib/use-escape-key'
import {
  createPointerGate,
  SAFE_ACTIVATE_GUARD_MS,
} from '@/lib/ui/safe-pointer-activate'
import { filtrarAtalhosPorFuncoes, type FuncoesAtivasMap } from '@/lib/personalizacao'

type Props = {
  isLight: boolean
  disabled?: boolean
  verMaisAberto: boolean
  onVerMais: (open: boolean) => void
  onEscolher: (atalho: ChatAtalho) => void
  /** Quando o menu "/" está aberto — reduz opacidade dos cards. */
  slashAberto?: boolean
}

function Chip({
  atalho,
  isLight,
  disabled,
  onEscolher,
  gate,
}: {
  atalho: ChatAtalho
  isLight: boolean
  disabled?: boolean
  onEscolher: (a: ChatAtalho) => void
  gate: ReturnType<typeof createPointerGate>
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      className="flex items-center gap-2 text-xs min-h-[44px] h-11 px-3 rounded-[var(--radius-md,12px)] text-left transition-colors disabled:opacity-50 min-w-0"
      style={{
        background: isLight ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.04)',
        border: isLight ? '1px solid rgba(0,0,0,0.08)' : '1px solid rgba(255,255,255,0.1)',
        color: isLight ? '#374151' : '#c8c4ba',
      }}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        gate.onPointerDown(e)
      }}
      onPointerUp={(e) => {
        if (e.button !== 0) return
        if (!gate.shouldActivate(e)) return
        e.preventDefault()
        e.stopPropagation()
        onEscolher(atalho)
      }}
      onPointerCancel={() => gate.cancel()}
      onClick={(e) => {
        // Só pointerup dispara a ação — evita click fantasma pós-overlay.
        e.preventDefault()
        e.stopPropagation()
      }}
    >
      <ChatAtalhoIconeView id={atalho.icone} size={14} className="flex-shrink-0" />
      <span className="truncate">{atalho.rotulo}</span>
    </button>
  )
}

function LinhaAtalho({
  atalho,
  isLight,
  disabled,
  onEscolher,
  gate,
}: {
  atalho: ChatAtalho
  isLight: boolean
  disabled?: boolean
  onEscolher: (a: ChatAtalho) => void
  gate: ReturnType<typeof createPointerGate>
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      className="w-full flex items-center gap-3 text-left min-h-[44px] py-1 transition-opacity disabled:opacity-50"
      style={{ color: isLight ? '#18213A' : '#F5F0E6' }}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        gate.onPointerDown(e)
      }}
      onPointerUp={(e) => {
        if (e.button !== 0) return
        if (!gate.shouldActivate(e)) return
        e.preventDefault()
        e.stopPropagation()
        onEscolher(atalho)
      }}
      onPointerCancel={() => gate.cancel()}
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
      }}
    >
      <ChatAtalhoIconeView
        id={atalho.icone}
        size={18}
        className="flex-shrink-0 opacity-70"
      />
      <span className="text-[17px] leading-snug font-normal break-words min-w-0">
        {atalho.rotulo}
      </span>
    </button>
  )
}

export function ChatAtalhosPainel({
  isLight,
  disabled,
  verMaisAberto,
  onVerMais,
  onEscolher,
  slashAberto = false,
}: Props) {
  const [funcoes, setFuncoes] = useState<FuncoesAtivasMap | null>(null)
  const destaque = useMemo(
    () => filtrarAtalhosPorFuncoes(atalhosDestaque(), funcoes),
    [funcoes],
  )
  const destaqueMobile = useMemo(() => destaque.slice(0, 3), [destaque])
  const restoMobile = useMemo(() => destaque.slice(3), [destaque])
  const grupos = useMemo(() => {
    return atalhosPorGrupo()
      .map((g) => ({
        ...g,
        itens: filtrarAtalhosPorFuncoes(g.itens, funcoes),
      }))
      .filter((g) => g.itens.length > 0)
  }, [funcoes])
  const gateRef = useRef(createPointerGate())
  const gate = gateRef.current

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const res = await fetch('/api/personalizacao')
        if (!res.ok) return
        const json = await res.json()
        if (!cancelled) setFuncoes(json.efetivo || null)
      } catch {
        /* soft-fail */
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEscapeKey(verMaisAberto, () => {
    onVerMais(false)
    gate.armGuard(SAFE_ACTIVATE_GUARD_MS)
  })

  useEffect(() => {
    gate.armGuard(SAFE_ACTIVATE_GUARD_MS)
  }, [gate])

  // Modal desktop: trava scroll do body. Mobile usa lista inline (sem overlay).
  useEffect(() => {
    if (!verMaisAberto) {
      gate.armGuard(SAFE_ACTIVATE_GUARD_MS)
      return
    }
    const mq = window.matchMedia('(min-width: 768px)')
    if (!mq.matches) {
      gate.armGuard(SAFE_ACTIVATE_GUARD_MS)
      return
    }
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
      gate.armGuard(SAFE_ACTIVATE_GUARD_MS)
    }
  }, [verMaisAberto, gate])

  return (
    <>
      {/* Mobile home: linhas simples (ícone + texto), sem caixa */}
      <div
        className="md:hidden w-full transition-opacity duration-200"
        style={{
          opacity: slashAberto ? 0.28 : 1,
          pointerEvents: slashAberto ? 'none' : undefined,
        }}
        aria-hidden={slashAberto || undefined}
      >
        <div className="flex flex-col gap-5">
          {destaqueMobile.map((a) => (
            <LinhaAtalho
              key={a.id}
              atalho={a}
              isLight={isLight}
              disabled={disabled || slashAberto}
              onEscolher={onEscolher}
              gate={gate}
            />
          ))}
        </div>
        {restoMobile.length > 0 && (
          <div className="mt-1">
            <button
              type="button"
              onPointerDown={(e) => {
                if (e.button !== 0) return
                gate.onPointerDown(e)
              }}
              onPointerUp={(e) => {
                if (e.button !== 0) return
                if (!gate.shouldActivate(e)) return
                onVerMais(!verMaisAberto)
              }}
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
              }}
              className="text-[14px] font-medium min-h-[40px] px-0 py-2 transition-colors"
              style={{ color: isLight ? '#6B6457' : '#9CA3AF' }}
            >
              {verMaisAberto ? 'Ver menos' : 'Ver mais'}
            </button>
            <div
              className="overflow-hidden transition-[max-height,opacity] duration-200 ease-out"
              style={{
                maxHeight: verMaisAberto ? 220 : 0,
                opacity: verMaisAberto ? 1 : 0,
              }}
              aria-hidden={!verMaisAberto}
            >
              <div className="max-h-[220px] overflow-y-auto overscroll-contain flex flex-col gap-5 pr-1 pb-1">
                {restoMobile.map((a) => (
                  <LinhaAtalho
                    key={a.id}
                    atalho={a}
                    isLight={isLight}
                    disabled={disabled || slashAberto}
                    onEscolher={(item) => {
                      onVerMais(false)
                      onEscolher(item)
                    }}
                    gate={gate}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Desktop: chips em grade (inalterado) */}
      <div
        className="hidden md:block w-full max-w-[760px] mx-auto transition-opacity duration-200"
        style={{
          opacity: slashAberto ? 0.28 : 1,
          pointerEvents: slashAberto ? 'none' : undefined,
        }}
        aria-hidden={slashAberto || undefined}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {destaque.map((a) => (
            <Chip
              key={a.id}
              atalho={a}
              isLight={isLight}
              disabled={disabled || slashAberto}
              onEscolher={onEscolher}
              gate={gate}
            />
          ))}
        </div>
        <div className="flex justify-center mt-3">
          <button
            type="button"
            onPointerDown={(e) => {
              if (e.button !== 0) return
              gate.onPointerDown(e)
            }}
            onPointerUp={(e) => {
              if (e.button !== 0) return
              if (!gate.shouldActivate(e)) return
              onVerMais(true)
            }}
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
            }}
            className="text-[12px] font-medium min-h-[44px] px-3 py-2 rounded-[var(--radius-sm,8px)] transition-colors"
            style={{ color: '#D4AF37' }}
          >
            Ver mais
          </button>
        </div>
      </div>

      {verMaisAberto && (
        <div className="hidden md:flex fixed inset-0 z-[80] items-end sm:items-center justify-center p-0 sm:p-4">
          <button
            type="button"
            className="absolute inset-0"
            aria-label="Fechar atalhos"
            style={{ background: 'rgba(0,0,0,0.45)' }}
            onPointerUp={(e) => {
              e.preventDefault()
              e.stopPropagation()
              onVerMais(false)
              gate.armGuard(SAFE_ACTIVATE_GUARD_MS)
            }}
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
            }}
          />
          <div
            role="dialog"
            aria-modal
            aria-label="Todos os atalhos"
            className="relative w-full sm:max-w-lg max-h-[85dvh] overflow-hidden rounded-t-2xl sm:rounded-2xl flex flex-col"
            style={{
              background: isLight ? '#FFFFFF' : '#16181D',
              border: `1px solid ${isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.1)'}`,
              boxShadow: '0 20px 50px rgba(0,0,0,0.35)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="flex items-center justify-between px-4 py-3 flex-shrink-0"
              style={{
                borderBottom: `1px solid ${isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.08)'}`,
              }}
            >
              <h3
                className="text-sm font-semibold"
                style={{ color: isLight ? '#18213A' : '#F5F0E6' }}
              >
                Atalhos
              </h3>
              <button
                type="button"
                aria-label="Fechar"
                onPointerUp={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  onVerMais(false)
                  gate.armGuard(SAFE_ACTIVATE_GUARD_MS)
                }}
                onClick={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                }}
                className="w-8 h-8 rounded-[var(--radius-sm,8px)] flex items-center justify-center"
                style={{ color: isLight ? '#666' : '#999' }}
              >
                <X size={16} />
              </button>
            </div>
            <div className="overflow-y-auto flex-1 min-h-0 px-4 py-3 space-y-4">
              {grupos.map((g) => (
                <div key={g.grupo}>
                  <div
                    className="text-[10px] font-bold tracking-widest mb-2"
                    style={{ color: isLight ? '#888' : '#666' }}
                  >
                    {g.rotulo.toUpperCase()}
                  </div>
                  <div className="space-y-1">
                    {g.itens.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        disabled={disabled}
                        onPointerDown={(e) => {
                          if (e.button !== 0) return
                          gate.onPointerDown(e)
                        }}
                        onPointerUp={(e) => {
                          if (e.button !== 0) return
                          if (!gate.shouldActivate(e)) return
                          e.preventDefault()
                          e.stopPropagation()
                          onVerMais(false)
                          gate.armGuard(SAFE_ACTIVATE_GUARD_MS)
                          onEscolher(a)
                        }}
                        onClick={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                        }}
                        className="w-full flex items-start gap-3 px-2.5 py-2.5 rounded-[var(--radius-md,12px)] text-left transition-colors disabled:opacity-50"
                        style={{
                          color: isLight ? '#18213A' : '#F5F0E6',
                        }}
                      >
                        <span
                          className="w-8 h-8 rounded-[var(--radius-sm,8px)] flex items-center justify-center flex-shrink-0 mt-0.5"
                          style={{
                            background: isLight
                              ? 'rgba(212,175,55,0.1)'
                              : 'rgba(212,175,55,0.12)',
                          }}
                        >
                          <ChatAtalhoIconeView id={a.icone} size={15} />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[13px] font-medium">{a.rotulo}</span>
                          <span
                            className="block text-[11px] mt-0.5"
                            style={{ color: isLight ? '#6B6457' : '#9CA3AF' }}
                          >
                            {a.descricao}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
