'use client'

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useRouter } from 'next/navigation'
import type { TutorialStep } from '@/lib/tutorial'

type Rect = { top: number; left: number; width: number; height: number }

const PAD = 10
const MOBILE_MQ = '(max-width: 1023px)'

function isMobileViewport() {
  if (typeof window === 'undefined') return true
  return window.matchMedia(MOBILE_MQ).matches
}

function candidateSelectors(step: TutorialStep): string[] {
  const mobile = isMobileViewport()
  const ordered = mobile
    ? [step.targetMobile, step.target]
    : [step.target, step.targetMobile]
  return ordered.filter((s): s is string => Boolean(s))
}

function findTargetEl(step: TutorialStep): HTMLElement | null {
  if (typeof document === 'undefined') return null
  for (const sel of candidateSelectors(step)) {
    const el = document.querySelector(sel) as HTMLElement | null
    if (!el) continue
    const style = window.getComputedStyle(el)
    if (style.display === 'none' || style.visibility === 'hidden') continue
    const r = el.getBoundingClientRect()
    if (r.width < 2 || r.height < 2) continue
    return el
  }
  return null
}

function readTargetRect(step: TutorialStep): Rect | null {
  const el = findTargetEl(step)
  if (!el) return null
  const r = el.getBoundingClientRect()
  // Elemento off-canvas (ex.: sidebar mobile fechada) — trata como ausente
  if (r.right < 8 || r.left > window.innerWidth - 8) return null
  if (r.bottom < 0 || r.top > window.innerHeight + 40) return null
  return { top: r.top, left: r.left, width: r.width, height: r.height }
}

function scrollTargetIntoView(step: TutorialStep) {
  const el = findTargetEl(step)
  if (!el) return
  try {
    el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' })
  } catch {
    el.scrollIntoView()
  }
}

type Props = {
  open: boolean
  isLight: boolean
  steps: TutorialStep[]
  /** Índice inicial ao abrir. */
  initialIndex?: number
  onFinish: (opts: { skipped: boolean; lastIndex: number }) => void
  onStepChange?: (index: number) => void
}

export function GuidedTour({
  open,
  isLight,
  steps,
  initialIndex = 0,
  onFinish,
  onStepChange,
}: Props) {
  const router = useRouter()
  const reduce = useReducedMotion()
  const titleId = useId()
  const balloonRef = useRef<HTMLDivElement | null>(null)
  const [stepIndex, setStepIndex] = useState(0)
  const [target, setTarget] = useState<Rect | null>(null)
  const [mounted, setMounted] = useState(false)
  const [typedDemo, setTypedDemo] = useState('')
  const skipGuard = useRef(false)
  const skippedMissing = useRef<Set<string>>(new Set())

  const total = steps.length
  const step = steps[stepIndex]
  const isLast = stepIndex >= total - 1
  const mobile = typeof window !== 'undefined' ? isMobileViewport() : false

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!open) return
    const start = Math.min(Math.max(0, initialIndex), Math.max(0, total - 1))
    setStepIndex(start)
    skipGuard.current = false
    skippedMissing.current = new Set()
  }, [open, initialIndex, total])

  useEffect(() => {
    if (!open || !step) return
    onStepChange?.(stepIndex)
  }, [open, stepIndex, step, onStepChange])

  const measure = useCallback(() => {
    if (!open || !step) return
    setTarget(readTargetRect(step))
  }, [open, step])

  // Pula passos cujo alvo não existe (permissão / viewport)
  useEffect(() => {
    if (!open || !step || skipGuard.current) return
    if (!step.target && !step.targetMobile) {
      setTarget(null)
      return
    }
    const t = window.setTimeout(() => {
      scrollTargetIntoView(step)
      window.setTimeout(() => {
        const rect = readTargetRect(step)
        if (rect) {
          setTarget(rect)
          return
        }
        skippedMissing.current.add(step.id)
        // Avança para o próximo passo ainda não pulado
        let next = stepIndex + 1
        while (next < total && skippedMissing.current.has(steps[next]?.id || '')) {
          next += 1
        }
        if (next < total) {
          setStepIndex(next)
          return
        }
        // Sem alvo no fim — balão centralizado
        setTarget(null)
      }, 180)
    }, 80)
    return () => window.clearTimeout(t)
  }, [open, step, stepIndex, total, steps])

  useLayoutEffect(() => {
    measure()
  }, [measure])

  useEffect(() => {
    if (!open) return
    const onResize = () => measure()
    window.addEventListener('resize', onResize)
    window.addEventListener('scroll', onResize, true)
    const id = window.setInterval(measure, 350)
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('scroll', onResize, true)
      window.clearInterval(id)
    }
  }, [open, measure])

  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [open])

  const finish = useCallback(
    (skipped: boolean) => {
      skipGuard.current = true
      onFinish({ skipped, lastIndex: stepIndex })
    },
    [onFinish, stepIndex],
  )

  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        finish(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, finish])

  // Focus trap leve no balão
  useEffect(() => {
    if (!open) return
    const el = balloonRef.current
    if (!el) return
    const focusable = el.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    )
    const first = focusable[0]
    first?.focus({ preventScroll: true })

    function onTab(e: KeyboardEvent) {
      if (e.key !== 'Tab' || !balloonRef.current) return
      const nodes = Array.from(
        balloonRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((n) => !n.hasAttribute('disabled'))
      if (nodes.length === 0) return
      const firstNode = nodes[0]
      const lastNode = nodes[nodes.length - 1]
      if (e.shiftKey && document.activeElement === firstNode) {
        e.preventDefault()
        lastNode.focus()
      } else if (!e.shiftKey && document.activeElement === lastNode) {
        e.preventDefault()
        firstNode.focus()
      }
    }
    window.addEventListener('keydown', onTab)
    return () => window.removeEventListener('keydown', onTab)
  }, [open, stepIndex])

  // Demo de digitação
  useEffect(() => {
    setTypedDemo('')
    if (!open || !step || step.demo !== 'type-ia' || reduce) return
    const phrase = 'Buscar documentos do cliente João'
    let i = 0
    const id = window.setInterval(() => {
      i += 1
      setTypedDemo(phrase.slice(0, i))
      if (i >= phrase.length) window.clearInterval(id)
    }, 38)
    return () => window.clearInterval(id)
  }, [open, step, reduce, stepIndex])

  const colors = useMemo(
    () =>
      isLight
        ? {
            overlay: 'rgba(15, 15, 15, 0.5)',
            panel: '#FFFFFF',
            border: '#E8D9A8',
            title: '#1E1E1E',
            body: '#5E5E5E',
            muted: '#9E9E9E',
            ghostBorder: '#E0E0E0',
            ghostText: '#4F4F4F',
            ring: 'rgba(212, 175, 55, 0.95)',
            cutout: 'rgba(244, 196, 48, 0.14)',
          }
        : {
            overlay: 'rgba(0, 0, 0, 0.72)',
            panel: '#141410',
            border: 'rgba(212, 175, 55, 0.35)',
            title: '#FFFFFF',
            body: '#B0B0B0',
            muted: '#777',
            ghostBorder: 'rgba(255,255,255,0.12)',
            ghostText: '#CCC',
            ring: 'rgba(212, 175, 55, 0.95)',
            cutout: 'rgba(212, 175, 55, 0.12)',
          },
    [isLight],
  )

  const spotlight = target
    ? {
        top: target.top - PAD,
        left: target.left - PAD,
        width: target.width + PAD * 2,
        height: target.height + PAD * 2,
      }
    : null

  const handPos = useMemo(() => {
    if (!spotlight || step?.demo !== 'click') return null
    return {
      top: spotlight.top + spotlight.height * 0.65,
      left: spotlight.left + spotlight.width * 0.72,
    }
  }, [spotlight, step?.demo])

  if (!open || !mounted || !step || total === 0) return null

  const goNext = () => {
    if (isLast) finish(false)
    else setStepIndex((i) => i + 1)
  }

  const goBack = () => setStepIndex((i) => Math.max(0, i - 1))

  const transitionSpot = reduce
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 280, damping: 28 }

  const balloonMotion = reduce
    ? {}
    : {
        initial: { opacity: 0, y: mobile ? 24 : 12 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: mobile ? 16 : 8 },
        transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] as const },
      }

  const balloonDesktopStyle: CSSProperties = (() => {
    if (mobile) return {}
    if (!spotlight) {
      return {
        top: '38%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
      }
    }
    const balloonW = Math.min(340, window.innerWidth - 32)
    const balloonH = 230
    const spaceBelow = window.innerHeight - (spotlight.top + spotlight.height)
    const placeBelow = spaceBelow >= balloonH + 24
    let top = placeBelow
      ? spotlight.top + spotlight.height + 14
      : Math.max(16, spotlight.top - balloonH - 14)
    let left = spotlight.left + spotlight.width / 2
    left = Math.min(
      Math.max(left, balloonW / 2 + 16),
      window.innerWidth - balloonW / 2 - 16,
    )
    top = Math.min(Math.max(top, 16), window.innerHeight - balloonH - 16)
    return {
      top,
      left,
      transform: 'translateX(-50%)',
    }
  })()

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-[100]"
      style={{ pointerEvents: 'auto' }}
    >
      {/* Overlay / spotlight */}
      {spotlight ? (
        <motion.div
          aria-hidden
          className="absolute rounded-2xl pointer-events-none"
          initial={false}
          animate={{
            top: spotlight.top,
            left: spotlight.left,
            width: spotlight.width,
            height: spotlight.height,
          }}
          transition={transitionSpot}
          style={{
            boxShadow: `0 0 0 9999px ${colors.overlay}`,
            background: colors.cutout,
            border: `2px solid ${colors.ring}`,
            zIndex: 1,
          }}
        />
      ) : (
        <div
          className="absolute inset-0"
          style={{ background: colors.overlay }}
          onClick={() => finish(true)}
        />
      )}

      {spotlight && (
        <div
          className="absolute inset-0 z-[1]"
          style={{ pointerEvents: 'auto' }}
          onClick={() => finish(true)}
        />
      )}

      {/* Cursor / mão */}
      <AnimatePresence>
        {handPos && !reduce && (
          <motion.div
            key={`hand-${step.id}`}
            aria-hidden
            className="pointer-events-none absolute z-[3]"
            initial={{ opacity: 0, scale: 0.8, y: -6 }}
            animate={{
              opacity: 1,
              scale: [1, 0.92, 1],
              y: [0, 4, 0],
            }}
            exit={{ opacity: 0 }}
            transition={{
              duration: 1.1,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
            style={{ top: handPos.top, left: handPos.left }}
          >
            <HandCursor />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Demo digitação flutuante */}
      <AnimatePresence>
        {step.demo === 'type-ia' && typedDemo && spotlight && !reduce && (
          <motion.div
            key="type-demo"
            aria-hidden
            className="pointer-events-none absolute z-[3] px-3 py-2 rounded-xl text-xs font-medium max-w-[240px]"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            style={{
              top: spotlight.top + 8,
              left: spotlight.left + 12,
              background: colors.panel,
              border: `1px solid ${colors.border}`,
              color: colors.title,
              boxShadow: '0 8px 24px rgba(0,0,0,0.2)',
            }}
          >
            {typedDemo}
            <span className="opacity-50">|</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Balão */}
      <AnimatePresence mode="wait">
        <motion.div
          key={step.id}
          ref={balloonRef}
          className={
            mobile
              ? 'fixed inset-x-0 bottom-0 z-[4] rounded-t-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl'
              : 'absolute z-[4] w-[min(340px,calc(100vw-2rem))] rounded-2xl p-5 shadow-2xl'
          }
          {...balloonMotion}
          style={{
            ...(mobile ? {} : balloonDesktopStyle),
            background: colors.panel,
            border: mobile
              ? `1px solid ${colors.border}`
              : `1px solid ${colors.border}`,
            boxShadow: isLight
              ? '0 16px 48px rgba(0,0,0,0.12)'
              : '0 20px 60px rgba(0,0,0,0.65)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {mobile && (
            <div
              className="mx-auto mb-3 h-1 w-10 rounded-full"
              style={{ background: isLight ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.15)' }}
            />
          )}

          <div className="flex items-start justify-between gap-3 mb-2">
            <h2
              id={titleId}
              className="text-base font-black leading-snug"
              style={{ color: colors.title }}
            >
              {step.title}
            </h2>
            <span
              className="text-[11px] font-bold tabular-nums shrink-0"
              style={{ color: '#D4AF37' }}
            >
              {stepIndex + 1} de {total}
            </span>
          </div>

          <p className="text-sm leading-relaxed mb-5" style={{ color: colors.body }}>
            {step.description}
          </p>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => finish(true)}
              className="text-xs font-medium px-3 py-2 rounded-xl transition-opacity hover:opacity-80"
              style={{ color: colors.muted }}
            >
              Pular
            </button>

            <div className="flex items-center gap-2 ml-auto">
              {stepIndex > 0 && (
                <button
                  type="button"
                  onClick={goBack}
                  className="text-xs font-semibold px-3.5 py-2 rounded-xl"
                  style={{
                    border: `1px solid ${colors.ghostBorder}`,
                    color: colors.ghostText,
                    background: 'transparent',
                  }}
                >
                  Voltar
                </button>
              )}

              {isLast && step.ctaPrimary ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      finish(false)
                      router.push(step.ctaPrimary!.href)
                    }}
                    className="btn-gold text-xs font-bold px-4 py-2 rounded-xl"
                  >
                    {step.ctaPrimary.label}
                  </button>
                  {step.ctaSecondary && (
                    <button
                      type="button"
                      onClick={() => finish(false)}
                      className="text-xs font-semibold px-3.5 py-2 rounded-xl"
                      style={{
                        border: `1px solid ${colors.ghostBorder}`,
                        color: colors.ghostText,
                        background: 'transparent',
                      }}
                    >
                      {step.ctaSecondary.label}
                    </button>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={goNext}
                  className="btn-gold text-xs font-bold px-4 py-2 rounded-xl"
                >
                  {isLast ? 'Concluir' : 'Próximo'}
                </button>
              )}
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>,
    document.body,
  )
}

function HandCursor() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M9 11V5.5a1.5 1.5 0 0 1 3 0V11m0 0V4.5a1.5 1.5 0 0 1 3 0V11m0 0V6.5a1.5 1.5 0 0 1 3 0V14c0 3.5-2 6-5.5 6S7 17.5 7 14V9.5a1.5 1.5 0 0 1 3 0V11"
        stroke="#D4AF37"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="rgba(212,175,55,0.15)"
      />
    </svg>
  )
}
