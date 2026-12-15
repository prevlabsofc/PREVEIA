'use client'

/**
 * Chips grandes (44px) para respostas rápidas no chat Marple IA.
 * Clique envia o valor via onSelect.
 */

export type ChatReplyChip = {
  label: string
  value: string
  /** Destaque (ex.: Gerar agora). */
  primary?: boolean
}

type Props = {
  chips: ChatReplyChip[]
  onSelect: (value: string) => void
  isLight?: boolean
  disabled?: boolean
  className?: string
}

export function ChatReplyChips({
  chips,
  onSelect,
  isLight = false,
  disabled = false,
  className = '',
}: Props) {
  if (!chips.length) return null
  const border = isLight ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.14)'
  const bg = isLight ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.05)'
  const text = isLight ? '#18213A' : '#F5F0E6'

  return (
    <div
      className={`flex flex-wrap gap-2 mt-2 ${className}`}
      role="group"
      aria-label="Opções de resposta"
    >
      {chips.map((c) => (
        <button
          key={`${c.label}:${c.value}`}
          type="button"
          disabled={disabled}
          onClick={() => onSelect(c.value)}
          className="min-h-[44px] px-3.5 rounded-xl text-[13px] font-semibold transition-opacity disabled:opacity-50"
          style={{
            background: c.primary
              ? 'rgba(212,175,55,0.22)'
              : bg,
            border: `1px solid ${
              c.primary ? 'rgba(212,175,55,0.5)' : border
            }`,
            color: c.primary ? (isLight ? '#18213A' : '#F5F0E6') : text,
          }}
        >
          {c.label}
        </button>
      ))}
    </div>
  )
}
