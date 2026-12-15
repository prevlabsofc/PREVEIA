'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  LimitePlanoModal,
  type LimitePlanoPayload,
} from '@/components/planos/LimitePlanoModal'
import {
  ehPlanLimitReached,
  normalizarPlanLimitPayload,
} from '@/lib/planos/plan-limite'

type LimitePlanoContextValue = {
  open: boolean
  payload: LimitePlanoPayload | null
  abrir: (p: LimitePlanoPayload | Record<string, unknown>) => boolean
  /** Abre se o body for PLAN_LIMIT_REACHED (ou legado reconhecível). */
  abrirSeLimite: (body: unknown) => boolean
  fechar: () => void
}

const LimitePlanoContext = createContext<LimitePlanoContextValue | null>(null)

export function LimitePlanoProvider({
  children,
  isLight = false,
}: {
  children: ReactNode
  isLight?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [payload, setPayload] = useState<LimitePlanoPayload | null>(null)

  const fechar = useCallback(() => setOpen(false), [])

  const abrir = useCallback(
    (p: LimitePlanoPayload | Record<string, unknown>) => {
      const norm = normalizarPlanLimitPayload(p)
      if (!norm) return false
      setPayload(norm)
      setOpen(true)
      return true
    },
    [],
  )

  const abrirSeLimite = useCallback(
    (body: unknown) => {
      if (ehPlanLimitReached(body) || normalizarPlanLimitPayload(body)) {
        return abrir((body || {}) as Record<string, unknown>)
      }
      return false
    },
    [abrir],
  )

  useEffect(() => {
    function onLimite(e: Event) {
      const detail = ((e as CustomEvent).detail || {}) as Record<string, unknown>
      abrir(detail)
    }
    window.addEventListener('marple:limite-plano', onLimite)
    window.addEventListener('marple:limite-cota', onLimite)
    return () => {
      window.removeEventListener('marple:limite-plano', onLimite)
      window.removeEventListener('marple:limite-cota', onLimite)
    }
  }, [abrir])

  const value = useMemo(
    () => ({ open, payload, abrir, abrirSeLimite, fechar }),
    [open, payload, abrir, abrirSeLimite, fechar],
  )

  return (
    <LimitePlanoContext.Provider value={value}>
      {children}
      <LimitePlanoModal
        open={open}
        payload={payload}
        onClose={fechar}
        isLight={isLight}
      />
    </LimitePlanoContext.Provider>
  )
}

export function useLimitePlanoModal(): LimitePlanoContextValue {
  const ctx = useContext(LimitePlanoContext)
  if (!ctx) {
    // Fallback seguro fora do provider (ex.: checkout).
    return {
      open: false,
      payload: null,
      abrir: () => false,
      abrirSeLimite: () => false,
      fechar: () => {},
    }
  }
  return ctx
}

/** Dispara o modal global a partir de qualquer tela. */
export function emitirLimitePlano(detail: Record<string, unknown>) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('marple:limite-plano', { detail }))
}

/** Compat: mesmo evento legado usado pelo ConsumoSidebar. */
export function emitirLimiteCota(detail: Record<string, unknown>) {
  emitirLimitePlano(detail)
}
