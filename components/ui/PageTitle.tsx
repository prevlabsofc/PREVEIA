'use client'

import type { LucideIcon } from 'lucide-react'

type Props = {
  /** Ícone do item de menu correspondente (sempre visível). */
  icon: LucideIcon
  /**
   * Parte em cor de texto primário.
   * Se omitida, o título inteiro fica no dourado (padrão de uma palavra).
   */
  lead?: string
  /** Parte dourada (`text-gradient-gold`). */
  accent: string
  className?: string
  iconSize?: number
}

/**
 * Título padrão das telas internas: ícone + duas cores (texto + dourado).
 * Usar como conteúdo de `PageContainer`/`PageHeader` (`title={<PageTitle … />}`)
 * ou dentro de um `<h1>` em páginas ainda sem PageContainer.
 */
export function PageTitle({
  icon: Icon,
  lead,
  accent,
  className = '',
  iconSize = 22,
}: Props) {
  const leadText = lead?.trim()
  return (
    <span className={`inline-flex items-center gap-2 min-w-0 ${className}`.trim()}>
      <Icon
        size={iconSize}
        color="var(--gold, #D4AF37)"
        className="flex-shrink-0"
        aria-hidden
      />
      <span className="min-w-0 truncate md:overflow-visible md:whitespace-normal">
        {leadText ? <span>{leadText} </span> : null}
        <span className="text-gradient-gold">{accent}</span>
      </span>
    </span>
  )
}
