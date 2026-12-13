'use client'

import { createContext, useContext } from 'react'
import { motion, useReducedMotion, type HTMLMotionProps } from 'framer-motion'
import {
  fadeUp,
  fadeUpTransition,
  MOTION_STAGGER_MAX,
  reducedMotionVariants,
  stagger,
  staggerIndex,
} from '@/lib/motion'

const InStaggerContext = createContext(false)

type ContainerProps = HTMLMotionProps<'div'> & {
  children: React.ReactNode
  /** Se true, não anima (ex.: loading). */
  disabled?: boolean
}

/**
 * Container que aplica stagger nos filhos FadeUp.
 * Limite prático: até MOTION_STAGGER_MAX (12) itens perceptíveis.
 */
export function Stagger({ children, disabled, ...rest }: ContainerProps) {
  const reduce = useReducedMotion()
  if (disabled || reduce) {
    return (
      <div className={rest.className} style={rest.style as React.CSSProperties | undefined}>
        {children}
      </div>
    )
  }
  return (
    <InStaggerContext.Provider value={true}>
      <motion.div
        variants={stagger}
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, amount: 0.1 }}
        {...rest}
      >
        {children}
      </motion.div>
    </InStaggerContext.Provider>
  )
}

type ItemProps = HTMLMotionProps<'div'> & {
  children: React.ReactNode
  /** Índice na lista — além de 11 não atrasa mais (teto 12). */
  index?: number
  as?: 'div' | 'li' | 'section'
}

export function FadeUp({ children, index = 0, as = 'div', ...rest }: ItemProps) {
  const reduce = useReducedMotion()
  const inStagger = useContext(InStaggerContext)
  const variants = reduce ? reducedMotionVariants : fadeUp
  const Comp = motion[as] as typeof motion.div

  return (
    <Comp
      variants={variants}
      {...(!inStagger
        ? {
            initial: 'hidden' as const,
            whileInView: 'show' as const,
            viewport: { once: true, amount: 0.1 },
            transition: {
              ...fadeUpTransition,
              delay: staggerIndex(index) * 0.05,
            },
          }
        : {})}
      {...(rest as HTMLMotionProps<'div'>)}
      style={{
        ...(typeof rest.style === 'object' && rest.style ? rest.style : {}),
        willChange: reduce ? undefined : 'opacity, transform',
      }}
    >
      {children}
    </Comp>
  )
}

export { MOTION_STAGGER_MAX }
