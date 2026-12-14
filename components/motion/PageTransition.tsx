'use client'

import { motion, useReducedMotion } from 'framer-motion'
import { pageIn, reducedMotionVariants } from '@/lib/motion'

/**
 * Animação de entrada de página (opacity + translateY).
 * Usar em template.tsx dos route groups — NÃO no root layout —
 * para sidebar, topnav e suporte permanecerem fixos.
 */
export function PageTransition({
  children,
  className,
}: {
  children: React.ReactNode
  /** Ex.: flex-1 min-h-0 em /chat — propaga altura sem afetar outras rotas. */
  className?: string
}) {
  const reduce = useReducedMotion()
  const variants = reduce ? reducedMotionVariants : pageIn

  return (
    <motion.div
      className={className}
      variants={variants}
      initial="hidden"
      animate="show"
      style={{ willChange: reduce ? undefined : 'opacity, transform' }}
    >
      {children}
    </motion.div>
  )
}
