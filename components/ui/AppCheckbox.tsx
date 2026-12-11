'use client'

import { Check } from 'lucide-react'
import type { ReactNode } from 'react'

type Props = {
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
  children: ReactNode
  isLight?: boolean
  className?: string
}

export function AppCheckbox({
  checked,
  onChange,
  disabled,
  children,
  isLight,
  className = '',
}: Props) {
  const text = isLight ? '#1E1E1E' : '#ffffff'
  const muted = isLight ? '#5E5E5E' : '#9ca3af'

  return (
    <label
      className={`flex cursor-pointer items-start gap-3 select-none ${disabled ? 'opacity-60 cursor-not-allowed' : ''} ${className}`.trim()}
    >
      <input
        type="checkbox"
        className="sr-only"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span
        className="app-checkbox mt-0.5 flex h-[18px] w-[18px] flex-shrink-0 items-center justify-center rounded-[5px]"
        data-checked={checked ? 'true' : 'false'}
        data-light={isLight ? 'true' : 'false'}
        aria-hidden
      >
        {checked ? <Check size={12} strokeWidth={3} className="text-black" /> : null}
      </span>
      <span className="min-w-0 flex-1 text-sm" style={{ color: text }}>
        {children}
      </span>
    </label>
  )
}

export function AppCheckboxMuted({ children, isLight }: { children: ReactNode; isLight?: boolean }) {
  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  return (
    <span className="mt-0.5 block text-[11px]" style={{ color: muted }}>
      {children}
    </span>
  )
}