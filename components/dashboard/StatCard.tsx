'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import type { LucideIcon } from 'lucide-react'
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
}

export function StatCard({
  icon: Icon,
  label,
  value,
  suffix = '',
  detail,
  detailColor = '#22C55E',
  href,
  tooltip,
  index = 0,
  isLight = true,
}: StatCardProps) {
  const numeric = typeof value === 'number' ? value : null
  const counted = useCountUp(numeric ?? 0)
  const shown = numeric !== null ? `${counted}${suffix}` : `${value}${suffix}`

  const bg = isLight ? '#FFFFFF' : '#141410'
  const border = isLight ? '#EADFC4' : 'rgba(212,175,55,0.22)'
  const numberColor = isLight ? '#18213A' : '#F5F0E6'
  const labelColor = isLight ? '#6B6457' : '#A39B8C'
  const shadow = isLight
    ? '0 4px 18px rgba(24, 33, 58, 0.06)'
    : '0 4px 18px rgba(0, 0, 0, 0.35)'

  const inner = (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.06, duration: 0.35 }}
      className="group h-full rounded-[20px] p-5 transition-all duration-200 hover:-translate-y-0.5"
      style={{
        background: bg,
        border: `1px solid ${border}`,
        boxShadow: shadow,
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = '#D4AF37'
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = border
      }}
      title={tooltip}
    >
      <div className="flex items-start justify-between gap-2 mb-3">
        <div
          className="text-[44px] leading-none font-extrabold tracking-tight tabular-nums"
          style={{ color: numberColor, fontWeight: 800 }}
        >
          {shown}
        </div>
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
          style={{
            background: isLight ? 'rgba(212,175,55,0.12)' : 'rgba(212,175,55,0.16)',
            border: '1px solid rgba(212,175,55,0.28)',
          }}
        >
          <Icon size={18} color="#D4AF37" strokeWidth={1.75} />
        </div>
      </div>
      <div
        className="text-[10px] font-bold tracking-[0.14em] uppercase"
        style={{ color: labelColor }}
      >
        {label}
      </div>
      {detail != null && detail !== '' && (
        <div className="text-[11px] font-semibold mt-2" style={{ color: detailColor }}>
          {detail}
        </div>
      )}
    </motion.div>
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
