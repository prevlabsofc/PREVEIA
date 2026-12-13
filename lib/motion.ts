import type { Transition, Variants } from 'framer-motion'

/** Máximo de itens com stagger em listas/cards/tabelas/formulários. */
export const MOTION_STAGGER_MAX = 12

export const pageInTransition: Transition = {
  duration: 0.35,
  ease: [0.22, 1, 0.36, 1],
}

export const fadeUpTransition: Transition = {
  duration: 0.32,
  ease: [0.22, 1, 0.36, 1],
}

export const tabTransition: Transition = {
  duration: 0.22,
  ease: [0.22, 1, 0.36, 1],
}

/**
 * Entrada de página — sem opacity 0 (evita “tela preta” na troca de rota
 * sobre o fundo escuro do shell). Só um leve translate.
 */
export const pageIn: Variants = {
  hidden: { opacity: 1, y: 8 },
  show: {
    opacity: 1,
    y: 0,
    transition: pageInTransition,
  },
}

/** Item individual: fade + subida curta. */
export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: {
    opacity: 1,
    y: 0,
    transition: fadeUpTransition,
  },
}

/** Troca de aba: fade + subida ainda mais curta. */
export const tabFadeUp: Variants = {
  hidden: { opacity: 0, y: 10 },
  show: {
    opacity: 1,
    y: 0,
    transition: tabTransition,
  },
  exit: {
    opacity: 0,
    y: 6,
    transition: { duration: 0.15, ease: 'easeIn' },
  },
}

/** Container com filhos em cascata. */
export const stagger: Variants = {
  hidden: {},
  show: {
    transition: {
      staggerChildren: 0.05,
      delayChildren: 0.04,
    },
  },
}

export const reducedMotionVariants: Variants = {
  hidden: { opacity: 1, y: 0 },
  show: { opacity: 1, y: 0 },
  exit: { opacity: 1, y: 0 },
}

/** Limita índice de delay/stagger ao teto de 12. */
export function staggerIndex(i: number, max = MOTION_STAGGER_MAX): number {
  return Math.min(Math.max(i, 0), max - 1)
}

export function staggerDelay(i: number, step = 0.05, max = MOTION_STAGGER_MAX): number {
  return staggerIndex(i, max) * step
}
