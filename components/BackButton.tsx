'use client'

import { useRouter } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { navegarComGuardFormularioPeca } from '@/lib/navegacao/guard-formulario-peca'

type Props = {
  /** Rota usada quando não há histórico para voltar. */
  fallbackHref?: string
  className?: string
  /** Só o ícone ← (ex.: topo da coluna esquerda em /ia). */
  iconOnly?: boolean
}

/**
 * Botão "Voltar" padrão das páginas internas.
 * Usa `router.back()`; sem histórico, navega para `fallbackHref` (ou `/dashboard`).
 */
export function BackButton({ fallbackHref = '/dashboard', className = '', iconOnly = false }: Props) {
  const router = useRouter()

  function handleBack() {
    const ir = () => {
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
    navegarComGuardFormularioPeca(ir)
  }

  if (iconOnly) {
    return (
      <button
        type="button"
        onClick={handleBack}
        className={`inline-flex items-center justify-center w-10 h-10 rounded-xl transition-opacity hover:opacity-70 ${className}`}
        style={{ color: '#D4AF37' }}
        aria-label="Voltar"
        title="Voltar"
      >
        <ArrowLeft size={18} />
      </button>
    )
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
