'use client'

import type { ReactNode } from 'react'
import { Loader2, RefreshCw } from 'lucide-react'
import { useLoadingGate, LOADING_GATE_MS } from '@/lib/ui/use-loading-gate'

type Props = {
  loading: boolean
  error?: string | null
  onRetry: () => void
  children: ReactNode
  timeoutMs?: number
  /** Mensagem quando o timeout dispara sem `error` explícito. */
  timeoutMessage?: string
  className?: string
  /** Spinner mínimo (ex.: boot do layout). */
  fullScreen?: boolean
  isLight?: boolean
}

/**
 * Enquanto `loading`, mostra spinner; após 8s (ou se `error`) mostra
 * estado de erro com "Tentar de novo" em vez de spinner eterno.
 */
export function LoadingGate({
  loading,
  error = null,
  onRetry,
  children,
  timeoutMs = LOADING_GATE_MS,
  timeoutMessage = 'A página demorou demais para carregar. Verifique a conexão e tente de novo.',
  className = '',
  fullScreen = false,
  isLight = false,
}: Props) {
  const { timedOut } = useLoadingGate({ loading, timeoutMs })
  const showError = Boolean(error) || (loading && timedOut)

  if (showError) {
    return (
      <div
        className={[
          'flex flex-col items-center justify-center gap-4 px-6 text-center',
          fullScreen ? 'min-h-[100dvh]' : 'min-h-[40vh] py-16',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
        role="alert"
      >
        <p
          className="text-sm max-w-md leading-relaxed"
          style={{ color: isLight ? '#4F4F4F' : '#aaa' }}
        >
          {error || timeoutMessage}
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-2 h-10 px-4 rounded-[var(--radius-md,12px)] text-sm font-medium"
          style={{
            background: 'rgba(212,175,55,0.16)',
            border: '1px solid rgba(212,175,55,0.4)',
            color: '#D4AF37',
          }}
        >
          <RefreshCw size={15} />
          Tentar de novo
        </button>
      </div>
    )
  }

  if (loading) {
    return (
      <div
        className={[
          'flex items-center justify-center',
          fullScreen ? 'min-h-[100dvh]' : 'min-h-[40vh] py-16',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
        aria-busy
        aria-label="Carregando"
      >
        <Loader2
          size={28}
          className="animate-spin"
          style={{ color: '#D4AF37' }}
          aria-hidden
        />
      </div>
    )
  }

  return <>{children}</>
}
