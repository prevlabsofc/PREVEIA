'use client'

import { useMemo, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'

const SESSION_KEY = 'marple:saudacao-animada'

/** true só na 1ª montagem da sessão (uma vez por aba). */
export function useSaudacaoSessionAnim(): boolean {
  const reduce = useReducedMotion()
  const [should] = useState(() => {
    if (typeof window === 'undefined') return false
    try {
      if (sessionStorage.getItem(SESSION_KEY) === '1') return false
      sessionStorage.setItem(SESSION_KEY, '1')
      return true
    } catch {
      return true
    }
  })
  return Boolean(should && !reduce)
}

type Props = {
  texto: string
  animate?: boolean
  className?: string
  style?: React.CSSProperties
}

/**
 * Anima "Olá," + nome (stagger ~600ms). Passe `animate` de `useSaudacaoSessionAnim()`.
 */
export function SaudacaoAnimada({ texto, animate = false, className, style }: Props) {
  const { prefixo, nome } = useMemo(() => {
    const t = String(texto || 'Olá').trim()
    if (t === 'Olá' || !t.includes(',')) {
      return { prefixo: t || 'Olá', nome: '' }
    }
    const idx = t.indexOf(',')
    return {
      prefixo: t.slice(0, idx + 1),
      nome: t.slice(idx + 1).trim(),
    }
  }, [texto])

  if (!animate) {
    return (
      <h1 className={className} style={style}>
        {texto}
      </h1>
    )
  }

  return (
    <h1 className={className} style={style} aria-label={texto}>
      <motion.span
        className="inline-block"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      >
        {prefixo}
      </motion.span>
      {nome ? (
        <motion.span
          className="inline-block ml-1.5"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
        >
          {nome}
        </motion.span>
      ) : null}
    </h1>
  )
}

type CascataProps = {
  children: React.ReactNode
  index: number
  animate?: boolean
  className?: string
  style?: React.CSSProperties
}

/** Entrada em cascata após a saudação (stagger 80ms). */
export function CascataAposSaudacao({
  children,
  index,
  animate = false,
  className,
  style,
}: CascataProps) {
  if (!animate) {
    return (
      <div className={className} style={style}>
        {children}
      </div>
    )
  }

  const delay = 0.55 + index * 0.08

  return (
    <motion.div
      className={className}
      style={style}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  )
}
