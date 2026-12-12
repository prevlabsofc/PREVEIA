'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import type { LucideIcon } from 'lucide-react'
import { FadeUp } from '@/components/motion/Stagger'
import { useCountUp } from '@/lib/hooks/useCountUp'

export interface StatCardProps {
  icon: LucideIcon
  label: string
  /** Valor numérico para count-up; se string, exibe direto. */
  value: number | string
  /** Sufixo após o número (ex.: "h"). */
  suffix?: string
  detail?: ReactNode
  detailColor?: string
  href?: string
  tooltip?: string
  index?: number
  isLight?: boolean
  /** Cor do ícone (padrão: dourado suave Marple). */
  iconColor?: string
}

export function StatCard({
  icon: Icon,
  label,
  value,
  suffix = '',
  detail,
  detailColor,
  href,
  tooltip,
  index = 0,
  isLight = true,
  iconColor = '#D4AF37',
}: StatCardProps) {
  const numeric = typeof value === 'number' ? value : null
  const counted = useCountUp(numeric ?? 0)
  const shown = numeric !== null ? `${counted}${suffix}` : `${value}${suffix}`

  const bg = isLight ? '#FFFFFF' : '#16181D'
  const border = isLight ? '#EADFC4' : 'rgba(255,255,255,0.07)'
  const numberColor = isLight ? '#18213A' : '#F5F0E6'
  const labelColor = isLight ? '#6B6457' : '#9CA3AF'
  const mutedDetail = isLight ? '#6B6457' : '#9CA3AF'
  const iconBg = isLight ? 'rgba(212,175,55,0.12)' : 'rgba(212,175,55,0.14)'
  const shadow = isLight
    ? '0 1px 2px rgba(24, 33, 58, 0.04)'
    : '0 1px 3px rgba(0, 0, 0, 0.22)'

  const inner = (
    <FadeUp
      index={index}
      className="group h-full rounded-2xl p-4 transition-colors duration-200"
      style={{
        background: bg,
        border: `1px solid ${border}`,
        boxShadow: shadow,
      }}
      title={tooltip}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <div
          className="text-[32px] md:text-[34px] leading-none font-extrabold tracking-tight tabular-nums"
          style={{ color: numberColor, fontWeight: 800 }}
        >
          {shown}
        </div>
        <div
          className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
          style={{
            background: iconBg,
            border: isLight
              ? '1px solid rgba(212,175,55,0.22)'
              : '1px solid rgba(212,175,55,0.2)',
          }}
        >
          <Icon size={15} color={iconColor} strokeWidth={1.75} />
        </div>
      </div>
      <div
        className="text-[10px] font-bold tracking-[0.14em] uppercase"
        style={{ color: labelColor }}
      >
        {label}
      </div>
      {detail != null && detail !== '' && (
        <div
          className="text-[11px] font-medium mt-1.5"
          style={{ color: detailColor || mutedDetail }}
        >
          {detail}
        </div>
      )}
    </FadeUp>
  )

  if (href) {
    return (
      <Link href={href} className="block h-full no-underline" aria-label={label}>
        {inner}
      </Link>
    )
  }
  return inner
}
