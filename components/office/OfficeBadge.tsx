'use client'

import { Building2, User } from 'lucide-react'
import { PERSONAL_OFFICE_LABEL } from '@/lib/office-scope'

type Props = {
  label: string
  isPersonal?: boolean
  isLight?: boolean
  compact?: boolean
}

export function OfficeBadge({
  label,
  isPersonal = false,
  isLight = false,
  compact = false,
}: Props) {
  const text = label || (isPersonal ? PERSONAL_OFFICE_LABEL : 'Escritório')
  const Icon = isPersonal ? User : Building2
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full font-bold ${
        compact ? 'text-[9px] px-1.5 py-0.5' : 'text-[10px] px-2 py-0.5'
      }`}
      style={{
        background: isLight ? 'rgba(24,33,58,0.06)' : 'rgba(212,175,55,0.12)',
        color: isLight ? '#18213A' : '#E8C96A',
        border: isLight ? '1px solid #EADFC4' : '1px solid rgba(212,175,55,0.28)',
      }}
      title={text}
    >
      <Icon size={compact ? 9 : 10} />
      <span className="truncate max-w-[120px]">{text}</span>
    </span>
  )
}
