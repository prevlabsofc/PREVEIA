'use client'

import { useRouter } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'

type Props = {
  /** Rota usada quando não há histórico para voltar. */
  fallbackHref?: string
  className?: string
}

/**
 * Botão "Voltar" padrão das páginas internas.
 * Usa `router.back()`; sem histórico, navega para `fallbackHref` (ou `/dashboard`).
 */
export function BackButton({ fallbackHref = '/dashboard', className = '' }: Props) {
  const router = useRouter()

  function handleBack() {
    if (typeof window !== 'undefined') {
      const ref = document.referrer
      const sameOrigin = Boolean(ref && ref.startsWith(window.location.origin))
      if (sameOrigin || window.history.length > 1) {
        router.back()
        return
      }
    }
    router.push(fallbackHref)
  }

  return (
    <button
      type="button"
      onClick={handleBack}
      className={`inline-flex items-center gap-2 text-sm font-medium transition-opacity hover:opacity-70 ${className}`}
      style={{ color: '#D4AF37' }}
      aria-label="Voltar"
    >
      <ArrowLeft size={16} />
      Voltar
    </button>
  )
}
