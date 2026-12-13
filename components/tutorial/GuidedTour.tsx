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
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { tourHrefForStep, type TutorialStep } from '@/lib/tutorial'
import { demoKindForStepId, StepDemo } from '@/components/tutorial/StepDemo'

type Rect = { top: number; left: number; width: number; height: number }
type Placement = 'below' | 'above' | 'right' | 'left' | 'center'

const PAD = 12
const MOBILE_MQ = '(max-width: 1023px)'
const CARD_MIN_W = 380
const CARD_MAX_W = 440
const CARD_H_EST = 380
const GAP = 16
const VIEW_PAD = 16

function isMobileViewport() {
  if (typeof window === 'undefined') return true
  return window.matchMedia(MOBILE_MQ).matches
}

function cardWidthForViewport() {
  if (typeof window === 'undefined') return CARD_MAX_W
  const vw = window.innerWidth
  if (vw < CARD_MIN_W + 32) return Math.max(280, vw - 32)
  return Math.min(CARD_MAX_W, Math.max(CARD_MIN_W, vw - 32))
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

function clamp(n: number, min: number, max: number) {
  return Math.min(Math.max(n, min), max)
}

function placeCard(
  spotlight: Rect | null,
  mobile: boolean,
  cardH: number,
  cardW: number,
): { top: number; left: number; placement: Placement } {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const w = Math.min(cardW, vw - VIEW_PAD * 2)
  const h = Math.min(cardH || CARD_H_EST, vh - VIEW_PAD * 2)

  if (mobile || !spotlight) {
    const top = clamp(vh - h - VIEW_PAD - 8, VIEW_PAD, vh - h - VIEW_PAD)
    return {
      top,
      left: (vw - w) / 2,
      placement: 'center',
    }
  }

  const spaceBelow = vh - (spotlight.top + spotlight.height)
  const spaceAbove = spotlight.top
  const spaceRight = vw - (spotlight.left + spotlight.width)
  const spaceLeft = spotlight.left

  const fits = (space: number) => space >= h + GAP + 8
  // Alvos na sidebar: preferir card à direita para não cortar o menu.
  const inSidebar = spotlight.left < 260

  let placement: Placement = 'below'
  if (inSidebar && fits(spaceRight)) placement = 'right'
  else if (fits(spaceBelow)) placement = 'below'
  else if (fits(spaceAbove)) placement = 'above'
  else if (fits(spaceRight)) placement = 'right'
  else if (fits(spaceLeft) && !inSidebar) placement = 'left'
  else {
    const ranked: { p: Placement; space: number }[] = inSidebar
      ? [
          { p: 'right', space: spaceRight },
          { p: 'below', space: spaceBelow },
          { p: 'above', space: spaceAbove },
        ]
      : [
          { p: 'below', space: spaceBelow },
          { p: 'above', space: spaceAbove },
          { p: 'right', space: spaceRight },
          { p: 'left', space: spaceLeft },
        ]
    ranked.sort((a, b) => b.space - a.space)
    placement = ranked[0]!.p
  }

  let top = 0
  let left = 0

  if (placement === 'below') {
    top = spotlight.top + spotlight.height + GAP
    left = spotlight.left + spotlight.width / 2 - w / 2
  } else if (placement === 'above') {
    top = spotlight.top - h - GAP
    left = spotlight.left + spotlight.width / 2 - w / 2
  } else if (placement === 'right') {
    top = spotlight.top + spotlight.height / 2 - h / 2
    left = spotlight.left + spotlight.width + GAP
  } else {
    top = spotlight.top + spotlight.height / 2 - h / 2
    left = spotlight.left - w - GAP
  }

  left = clamp(left, VIEW_PAD, vw - w - VIEW_PAD)
  top = clamp(top, VIEW_PAD, vh - h - VIEW_PAD)

  return { top, left, placement }
}

type Props = {
  open: boolean
  isLight: boolean
  steps: TutorialStep[]
  initialIndex?: number
  onFinish: (opts: { skipped: boolean; lastIndex: number }) => void
  onStepChange?: (index: number) => void
  /** Consumo real de petições (null = ainda carregando / ilustração). */
  peticoesUsadas?: number | null
}

export function GuidedTour({
  open,
  isLight,
  steps,
  initialIndex = 0,
  onFinish,
  onStepChange,
  peticoesUsadas = null,
}: Props) {
  const router = useRouter()
  const reduce = useReducedMotion()
  const titleId = useId()
  const balloonRef = useRef<HTMLDivElement | null>(null)
  const navigatedFor = useRef<Set<string>>(new Set())
  const [stepIndex, setStepIndex] = useState(0)
  const [target, setTarget] = useState<Rect | null>(null)
  const [mounted, setMounted] = useState(false)
  const [entered, setEntered] = useState(false)
  const [placement, setPlacement] = useState<Placement>('center')
  const [cardPos, setCardPos] = useState({ top: 0, left: 0 })
  const [cardSize, setCardSize] = useState({ w: CARD_MAX_W, h: CARD_H_EST })
  const [mobile, setMobile] = useState(false)
  const skipGuard = useRef(false)
  const skippedMissing = useRef<Set<string>>(new Set())

  const total = steps.length
  const step = steps[stepIndex]
  const isLast = stepIndex >= total - 1

  const openRef = useRef(open)
  const stepRef = useRef(step)
  const cardSizeRef = useRef(cardSize)
  const onStepChangeRef = useRef(onStepChange)
  const onFinishRef = useRef(onFinish)
  openRef.current = open
  stepRef.current = step
  cardSizeRef.current = cardSize
  onStepChangeRef.current = onStepChange
  onFinishRef.current = onFinish
  const wasOpen = useRef(false)

  useEffect(() => {
    setMounted(true)
    setMobile(isMobileViewport())
    setCardSize((prev) => ({ ...prev, w: cardWidthForViewport() }))
  }, [])

  // Só reinicia índice ao abrir (não a cada mudança de initialIndex em voo)
  useEffect(() => {
    if (!open) {
      wasOpen.current = false
      setEntered(false)
      navigatedFor.current = new Set()
      return
    }
    const opening = !wasOpen.current
    wasOpen.current = true
    if (opening) {
      const start = Math.min(Math.max(0, initialIndex), Math.max(0, total - 1))
      setStepIndex(start)
      skipGuard.current = false
      skippedMissing.current = new Set()
      navigatedFor.current = new Set()
    }
    const t = window.setTimeout(() => setEntered(true), reduce ? 0 : 40)
    return () => window.clearTimeout(t)
  }, [open, initialIndex, total, reduce])

  useEffect(() => {
    if (!open || !step) return
    // Ref: identidade do callback NÃO re-dispara (evitava loop tutorial_passo).
    onStepChangeRef.current?.(stepIndex)
  }, [open, stepIndex, step?.id])

  const sameRect = (a: Rect | null, b: Rect | null) => {
    if (a === b) return true
    if (!a || !b) return false
    return (
      Math.abs(a.top - b.top) < 0.5 &&
      Math.abs(a.left - b.left) < 0.5 &&
      Math.abs(a.width - b.width) < 0.5 &&
      Math.abs(a.height - b.height) < 0.5
    )
  }

  const measure = useCallback(() => {
    if (!openRef.current || !stepRef.current) return
    const current = stepRef.current
    const rect = readTargetRect(current)
    setTarget((prev) => (sameRect(prev, rect) ? prev : rect))
    const mob = isMobileViewport()
    setMobile((prev) => (prev === mob ? prev : mob))

    const measuredH =
      balloonRef.current?.offsetHeight || cardSizeRef.current.h || CARD_H_EST
    const measuredW = cardWidthForViewport()
    setCardSize((prev) =>
      Math.abs(prev.h - measuredH) < 1 && Math.abs(prev.w - measuredW) < 1
        ? prev
        : { w: measuredW, h: measuredH },
    )

    const next = placeCard(
      rect
        ? {
            top: rect.top - PAD,
            left: rect.left - PAD,
            width: rect.width + PAD * 2,
            height: rect.height + PAD * 2,
          }
        : null,
      mob,
      measuredH,
      measuredW,
    )
    setPlacement((prev) => (prev === next.placement ? prev : next.placement))
    setCardPos((prev) =>
      Math.abs(prev.top - next.top) < 0.5 && Math.abs(prev.left - next.left) < 0.5
        ? prev
        : { top: next.top, left: next.left },
    )
  }, [])

  // Resolve target: scroll → navigate if missing → card centralizado
  useEffect(() => {
    if (!open || !step || skipGuard.current) return
    if (!step.target && !step.targetMobile) {
      setTarget(null)
      measure()
      return
    }

    let cancelled = false
    const run = async () => {
      scrollTargetIntoView(step)
      await wait(reduce ? 40 : 220)
      if (cancelled) return

      let rect = readTargetRect(step)
      if (rect) {
        measure()
        return
      }

      const href = tourHrefForStep(step)
      if (href && !navigatedFor.current.has(step.id)) {
        navigatedFor.current.add(step.id)
        router.push(href)
        await wait(reduce ? 120 : 520)
        if (cancelled) return
        scrollTargetIntoView(step)
        await wait(reduce ? 40 : 260)
        if (cancelled) return
        rect = readTargetRect(step)
        if (rect) {
          measure()
          return
        }
      }

      skippedMissing.current.add(step.id)
      setTarget(null)
      measure()
    }

    void run()
    return () => {
      cancelled = true
    }
  }, [open, step, stepIndex, router, reduce, measure])

  useLayoutEffect(() => {
    if (!open) return
    measure()
  }, [open, stepIndex, measure])

  useEffect(() => {
    if (!open) return
    const onResize = () => measure()
    window.addEventListener('resize', onResize)
    window.addEventListener('scroll', onResize, true)
    const id = window.setInterval(measure, 320)
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('scroll', onResize, true)
      window.clearInterval(id)
    }
  }, [open, measure])

  // Reposiciona quando a altura real do card muda (conteúdo / demo)
  useEffect(() => {
    if (!open || !balloonRef.current) return
    const el = balloonRef.current
    const ro = new ResizeObserver(() => measure())
    ro.observe(el)
    return () => ro.disconnect()
  }, [open, stepIndex, measure])

  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [open])

  const finish = useCallback((skipped: boolean) => {
    skipGuard.current = true
    onFinishRef.current({ skipped, lastIndex: stepIndex })
  }, [stepIndex])

  const goNext = useCallback(() => {
    if (isLast) finish(false)
    else setStepIndex((i) => i + 1)
  }, [isLast, finish])

  const goBack = useCallback(() => {
    setStepIndex((i) => Math.max(0, i - 1))
  }, [])

  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        finish(true)
        return
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        goNext()
        return
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        goBack()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, finish, goNext, goBack])

  useEffect(() => {
    if (!open) return
    const el = balloonRef.current
    if (!el) return
    const focusable = el.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    )
    focusable[0]?.focus({ preventScroll: true })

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

  const colors = useMemo(
    () =>
      isLight
        ? {
            overlay: 'rgba(15, 15, 15, 0.52)',
            panel: '#FFFFFF',
            border: '#E8D9A8',
            title: '#1E1E1E',
            body: '#4F4F4F',
            muted: '#9E9E9E',
            ghostBorder: '#E0E0E0',
            ghostText: '#4F4F4F',
            ghostBg: 'transparent',
            outlineBg: '#FFFFFF',
            ring: 'rgba(212, 175, 55, 0.9)',
            cutout: 'rgba(244, 196, 48, 0.12)',
            progressTrack: 'rgba(0,0,0,0.08)',
            progressFill: '#D4AF37',
            arrow: '#D4AF37',
          }
        : {
            overlay: 'rgba(0, 0, 0, 0.72)',
            panel: '#141410',
            border: 'rgba(212, 175, 55, 0.35)',
            title: '#FFFFFF',
            body: '#C4C4C4',
            muted: '#888',
            ghostBorder: 'rgba(255,255,255,0.12)',
            ghostText: '#DDD',
            ghostBg: 'transparent',
            outlineBg: 'rgba(255,255,255,0.03)',
            ring: 'rgba(212, 175, 55, 0.95)',
            cutout: 'rgba(212, 175, 55, 0.12)',
            progressTrack: 'rgba(255,255,255,0.1)',
            progressFill: '#D4AF37',
            arrow: '#D4AF37',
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

  if (!open || !mounted || !step || total === 0) return null

  const transitionSpot = reduce
    ? { duration: 0.18 }
    : { type: 'spring' as const, stiffness: 260, damping: 30, mass: 0.8 }

  const progress = ((stepIndex + 1) / total) * 100
  const demoKind = demoKindForStepId(step.id)

  const ArrowIcon =
    placement === 'below'
      ? ArrowUp
      : placement === 'above'
        ? ArrowDown
        : placement === 'right'
          ? ArrowLeft
          : placement === 'left'
            ? ArrowRight
            : null

  const arrowNudge =
    placement === 'below'
      ? { x: 0, y: -4 }
      : placement === 'above'
        ? { x: 0, y: 4 }
        : placement === 'right'
          ? { x: -4, y: 0 }
          : placement === 'left'
            ? { x: 4, y: 0 }
            : { x: 0, y: 0 }

  const arrowStyle: CSSProperties | null =
    ArrowIcon && placement !== 'center'
      ? placement === 'below'
        ? { top: -26, left: '50%', marginLeft: -12 }
        : placement === 'above'
          ? { bottom: -26, left: '50%', marginLeft: -12 }
          : placement === 'right'
            ? { left: -26, top: 40 }
            : { right: -26, top: 40 }
      : null

  const btnBase: CSSProperties = {
    height: 40,
    minHeight: 40,
    paddingLeft: 16,
    paddingRight: 16,
    borderRadius: 12,
    fontSize: 14,
    fontWeight: 600,
    lineHeight: 1,
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-[100]"
      style={{ pointerEvents: 'auto' }}
    >
      {/* Backdrop fade-in */}
      <motion.div
        aria-hidden
        className="absolute inset-0"
        initial={reduce ? { opacity: 1 } : { opacity: 0 }}
        animate={{ opacity: entered ? 1 : 0 }}
        transition={{ duration: reduce ? 0.12 : 0.18, ease: 'easeOut' }}
        style={{ background: spotlight ? 'transparent' : colors.overlay }}
        onPointerUp={(e) => {
          e.preventDefault()
          e.stopPropagation()
          finish(true)
        }}
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
        }}
      />

      {/* Spotlight cutout */}
      {spotlight && (
        <motion.div
          aria-hidden
          className="absolute rounded-2xl pointer-events-none z-[1]"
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
          }}
        >
          {!reduce && (
            <motion.div
              className="absolute inset-[-3px] rounded-2xl pointer-events-none"
              style={{ border: `1px solid ${colors.ring}` }}
              animate={{ opacity: [0.35, 0.85, 0.35] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
            />
          )}
        </motion.div>
      )}

      {spotlight && (
        <div
          className="absolute inset-0 z-[1]"
          style={{ pointerEvents: 'auto' }}
          onPointerUp={(e) => {
            e.preventDefault()
            e.stopPropagation()
            finish(true)
          }}
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
          }}
        />
      )}

      {/* Card */}
      <motion.div
        ref={balloonRef}
        className="absolute z-[4] flex flex-col shadow-2xl"
        initial={
          reduce
            ? { opacity: 0 }
            : { opacity: 0, scale: 0.96, top: cardPos.top, left: cardPos.left }
        }
        animate={{
          opacity: entered ? 1 : 0,
          scale: reduce ? 1 : entered ? 1 : 0.96,
          top: cardPos.top,
          left: cardPos.left,
        }}
        transition={
          reduce
            ? { duration: 0.18 }
            : {
                opacity: { duration: 0.18 },
                scale: { duration: 0.18, ease: [0.22, 1, 0.36, 1] },
                top: transitionSpot,
                left: transitionSpot,
              }
        }
        style={{
          background: colors.panel,
          border: `1px solid ${colors.border}`,
          borderRadius: 16,
          boxShadow: isLight
            ? '0 18px 50px rgba(0,0,0,0.14)'
            : '0 22px 64px rgba(0,0,0,0.65)',
          padding: 24,
          width: cardSize.w,
          maxWidth: 'calc(100vw - 32px)',
          minWidth: Math.min(CARD_MIN_W, cardSize.w),
          maxHeight: 'calc(100vh - 32px)',
          overflow: 'auto',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Seta única apontando ao alvo */}
        {spotlight && ArrowIcon && arrowStyle && (
          <motion.div
            key={`arrow-${placement}-${step.id}`}
            aria-hidden
            className="absolute pointer-events-none z-[5]"
            style={arrowStyle}
            initial={false}
            animate={
              reduce
                ? { x: 0, y: 0, opacity: 1 }
                : {
                    x: [0, arrowNudge.x, 0],
                    y: [0, arrowNudge.y, 0],
                    opacity: 1,
                  }
            }
            transition={
              reduce
                ? { duration: 0 }
                : { duration: 1.2, repeat: Infinity, ease: 'easeInOut' }
            }
          >
            <ArrowIcon size={24} strokeWidth={2.4} color={colors.arrow} />
          </motion.div>
        )}

        <div className="flex justify-end mb-3">
          <span
            className="tabular-nums"
            style={{ color: colors.muted, fontSize: 13, lineHeight: 1.2 }}
          >
            {stepIndex + 1} de {total}
          </span>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={step.id}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: reduce ? 0.1 : 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col min-h-0"
          >
            <div className="mb-4">
              <StepDemo
                kind={demoKind}
                isLight={isLight}
                peticoesUsadas={peticoesUsadas}
              />
            </div>

            <h2
              id={titleId}
              className="mb-2"
              style={{
                color: colors.title,
                fontSize: 18,
                fontWeight: 600,
                lineHeight: 1.35,
              }}
            >
              {step.title}
            </h2>

            <p
              className="mb-5"
              style={{
                color: colors.body,
                fontSize: 15,
                lineHeight: 1.6,
              }}
            >
              {step.description}
            </p>

            <div className="flex items-center flex-wrap" style={{ gap: 12 }}>
              <button
                type="button"
                onClick={() => finish(true)}
                style={{
                  ...btnBase,
                  border: 'none',
                  background: colors.ghostBg,
                  color: colors.muted,
                }}
                className="transition-opacity hover:opacity-70"
              >
                Pular
              </button>

              {stepIndex > 0 && (
                <button
                  type="button"
                  onClick={goBack}
                  style={{
                    ...btnBase,
                    border: `1px solid ${colors.ghostBorder}`,
                    background: colors.outlineBg,
                    color: colors.ghostText,
                  }}
                >
                  Voltar
                </button>
              )}

              <div className="flex items-center ml-auto" style={{ gap: 12 }}>
                {isLast && step.ctaPrimary ? (
                  <>
                    {step.ctaSecondary && (
                      <button
                        type="button"
                        onClick={() => finish(false)}
                        style={{
                          ...btnBase,
                          border: `1px solid ${colors.ghostBorder}`,
                          background: colors.outlineBg,
                          color: colors.ghostText,
                        }}
                      >
                        {step.ctaSecondary.label}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        finish(false)
                        router.push(step.ctaPrimary!.href)
                      }}
                      className="btn-gold"
                      style={btnBase}
                    >
                      {step.ctaPrimary.label}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={goNext}
                    className="btn-gold"
                    style={btnBase}
                  >
                    {isLast ? 'Começar' : 'Próximo'}
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </AnimatePresence>

        {/* Barrinha de progresso no rodapé */}
        <div
          className="mt-5 rounded-full overflow-hidden shrink-0"
          style={{ height: 3, background: colors.progressTrack }}
        >
          <motion.div
            className="h-full rounded-full"
            style={{ background: colors.progressFill }}
            initial={false}
            animate={{ width: `${progress}%` }}
            transition={
              reduce
                ? { duration: 0.15 }
                : { type: 'spring', stiffness: 260, damping: 28 }
            }
          />
        </div>
      </motion.div>
    </div>,
    document.body,
  )
}

function wait(ms: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms)
  })
}
