'use client'

import { useState, useEffect, ReactNode } from 'react'

interface GlassCardProps {
  children: ReactNode
  className?: string
  gold?: boolean
  intensity?: number
  style?: React.CSSProperties
  onClick?: () => void
  /** Aplicado ao wrapper interno do conteúdo. Necessário quando o card é um
   *  container flex, pois o conteúdo não é filho direto do card. */
  contentClassName?: string
  contentStyle?: React.CSSProperties
}

export function GlassCard({ children, className = '', gold = false, intensity = 1, style = {}, onClick, contentClassName = '', contentStyle }: GlassCardProps) {
  const [isHovered, setIsHovered] = useState(false)
  const [isLight, setIsLight] = useState(false)

  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  const c = gold ? '212,175,55' : '255,255,255'
  const blurPx = Math.round(32 * intensity)
  const borderAlpha = isHovered ? (gold ? 0.4 : 0.28) : (gold ? 0.25 : 0.14)

  /* Brilho uniforme: gradiente vertical suave (evita faixa diagonal/vertical do 135deg). */
  const bgDark = gold
    ? 'linear-gradient(180deg, rgba(212,175,55,0.11) 0%, rgba(212,175,55,0.04) 55%, rgba(255,255,255,0.02) 100%)'
    : 'linear-gradient(180deg, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0.03) 55%, rgba(255,255,255,0.02) 100%)'

  const shadowDark = isHovered
    ? `0 20px 60px rgba(0,0,0,0.45), 0 0 20px rgba(212,175,55,0.08), inset 0 1px 0 rgba(255,255,255,0.22)`
    : `0 20px 60px rgba(0,0,0,0.45), 0 8px 24px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.2)`

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onClick={onClick}
      className={`relative overflow-hidden transition-[border-color,box-shadow] duration-300 ${className}`}
      style={{
        background: isLight
          ? (gold ? 'linear-gradient(90deg, #FFF4D6, #FFF8E8)' : '#FFFFFF')
          : bgDark,
        backdropFilter: isLight ? undefined : `blur(${blurPx}px) saturate(180%)`,
        WebkitBackdropFilter: isLight ? undefined : `blur(${blurPx}px) saturate(180%)`,
        border: isLight
          ? `1px solid ${gold ? '#F0D890' : '#EDEDED'}`
          : `1px solid rgba(${c}, ${borderAlpha})`,
        borderRadius: 24,
        boxShadow: isLight ? '0 1px 2px rgba(0,0,0,0.03)' : shadowDark,
        ...style,
      }}
    >
      {/* Brilho uniforme só no topo (sem faixa vertical/diagonal) */}
      {!isLight && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-px"
          style={{
            background: `linear-gradient(90deg, transparent 8%, rgba(${c},0.45) 50%, transparent 92%)`,
          }}
        />
      )}

      <div className={`relative z-10 ${contentClassName}`} style={contentStyle}>
        {children}
      </div>
    </div>
  )
}
