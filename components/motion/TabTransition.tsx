'use client'

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { reducedMotionVariants, tabFadeUp } from '@/lib/motion'

type Props = {
  /** Chave da aba/visão ativa — dispara a animação na troca. */
  tabKey: string
  children: React.ReactNode
  className?: string
}

/**
 * Fade + subida curta ao trocar conteúdo de abas internas.
 */
export function TabTransition({ tabKey, children, className }: Props) {
  const reduce = useReducedMotion()
  const variants = reduce ? reducedMotionVariants : tabFadeUp

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={tabKey}
        variants={variants}
        initial="hidden"
        animate="show"
        exit="exit"
        className={className}
        style={{ willChange: reduce ? undefined : 'opacity, transform' }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  )
}
