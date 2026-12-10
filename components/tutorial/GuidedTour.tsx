'use client'

import { useCallback, useEffect, useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { TUTORIAL_STEPS, type TutorialStep } from '@/lib/tutorial'

type Rect = { top: number; left: number; width: number; height: number }

type BalloonPos = {
  top: number
  left: number
  placement: 'center' | 'below' | 'above'
}

const PAD = 10
const MOBILE_MQ = '(max-width: 1023px)'

function isMobileViewport() {
  if (typeof window === 'undefined') return true
  return window.matchMedia(MOBILE_MQ).matches
}

function readTargetRect(step: TutorialStep): Rect | null {
  if (!step.target || typeof document === 'undefined') return null
  if (isMobileViewport()) return null
  const el = document.querySelector(step.target) as HTMLElement | null
  if (!el) return null
  const r = el.getBoundingClientRect()
  if (r.width < 2 || r.height < 2) return null
  return { top: r.top, left: r.left, width: r.width, height: r.height }
}

function computeBalloon(step: TutorialStep, target: Rect | null): BalloonPos {
  if (!target || typeof window === 'undefined') {
    return {
      top: Math.round(window.innerHeight * 0.38),
      left: Math.round(window.innerWidth / 2),
      placement: 'center',
    }
  }

  const balloonW = Math.min(340, window.innerWidth - 32)
  const balloonH = 220
  const spaceBelow = window.innerHeight - (target.top + target.height)
  const placeBelow = spaceBelow >= balloonH + 24

  let top = placeBelow
    ? target.top + target.height + 16
    : Math.max(16, target.top - balloonH - 16)
  let left = target.left + target.width / 2

  left = Math.min(Math.max(left, balloonW / 2 + 16), window.innerWidth - balloonW / 2 - 16)
  top = Math.min(Math.max(top, 16), window.innerHeight - balloonH - 16)

  return { top, left, placement: placeBelow ? 'below' : 'above' }
}

type Props = {
  open: boolean
  isLight: boolean
  onFinish: () => void
}

export function GuidedTour({ open, isLight, onFinish }: Props) {
  const [stepIndex, setStepIndex] = useState(0)
  const [target, setTarget] = useState<Rect | null>(null)
  const [balloon, setBalloon] = useState<BalloonPos>({ top: 0, left: 0, placement: 'center' })
  const [mounted, setMounted] = useState(false)

  const step = TUTORIAL_STEPS[stepIndex]
  const total = TUTORIAL_STEPS.length
  const isLast = stepIndex === total - 1

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (open) setStepIndex(0)
  }, [open])

  const measure = useCallback(() => {
    if (!open || !step) return
    const rect = readTargetRect(step)
    setTarget(rect)
    setBalloon(computeBalloon(step, rect))
  }, [open, step])

  useLayoutEffect(() => {
    measure()
  }, [measure])

  useEffect(() => {
    if (!open) return
    const onResize = () => measure()
    window.addEventListener('resize', onResize)
    window.addEventListener('scroll', onResize, true)
    const id = window.setInterval(measure, 400)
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

  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onFinish()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onFinish])

  if (!open || !mounted || !step) return null

  const colors = isLight
    ? {
        overlay: 'rgba(15, 15, 15, 0.45)',
        panel: '#FFFFFF',
        border: '#E8D9A8',
        title: '#1E1E1E',
        body: '#5E5E5E',
        muted: '#9E9E9E',
        ghostBorder: '#E0E0E0',
        ghostText: '#4F4F4F',
        ring: 'rgba(212, 175, 55, 0.95)',
        cutout: 'rgba(244, 196, 48, 0.18)',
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
      }

  const spotlight = target
    ? {
        top: target.top - PAD,
        left: target.left - PAD,
        width: target.width + PAD * 2,
        height: target.height + PAD * 2,
      }
    : null

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="marple-tour-title"
      className="fixed inset-0 z-[100]"
      style={{ pointerEvents: 'auto' }}
    >
      {spotlight ? (
        <div
          aria-hidden
          className="absolute rounded-2xl pointer-events-none"
          style={{
            top: spotlight.top,
            left: spotlight.left,
            width: spotlight.width,
            height: spotlight.height,
            boxShadow: `0 0 0 9999px ${colors.overlay}`,
            background: colors.cutout,
            border: `2px solid ${colors.ring}`,
            zIndex: 1,
          }}
        />
      ) : (
        <div className="absolute inset-0" style={{ background: colors.overlay }} onClick={onFinish} />
      )}

      {/* Camada clicável fora do balão (quando há spotlight) */}
      {spotlight && (
        <div className="absolute inset-0 z-[1]" style={{ pointerEvents: 'auto' }} onClick={onFinish} />
      )}

      {/* Balão */}
      <div
        className="absolute z-[2] w-[min(340px,calc(100vw-2rem))] rounded-2xl p-5 shadow-2xl"
        style={{
          top: balloon.top,
          left: balloon.left,
          transform: balloon.placement === 'center' ? 'translate(-50%, -50%)' : 'translateX(-50%)',
          background: colors.panel,
          border: `1px solid ${colors.border}`,
          boxShadow: isLight
            ? '0 16px 48px rgba(0,0,0,0.12)'
            : '0 20px 60px rgba(0,0,0,0.65)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-2">
          <h2
            id="marple-tour-title"
            className="text-base font-black leading-snug"
            style={{ color: colors.title }}
          >
            {step.title}
          </h2>
          <span className="text-[11px] font-bold tabular-nums shrink-0" style={{ color: '#D4AF37' }}>
            {stepIndex + 1} de {total}
          </span>
        </div>

        <p className="text-sm leading-relaxed mb-5" style={{ color: colors.body }}>
          {step.description}
        </p>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onFinish}
            className="text-xs font-medium px-3 py-2 rounded-xl transition-opacity hover:opacity-80"
            style={{ color: colors.muted }}
          >
            Pular tutorial
          </button>

          <div className="flex items-center gap-2 ml-auto">
            {stepIndex > 0 && (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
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
            <button
              type="button"
              onClick={() => {
                if (isLast) onFinish()
                else setStepIndex((i) => i + 1)
              }}
              className="btn-gold text-xs font-bold px-4 py-2 rounded-xl"
            >
              {isLast ? 'Concluir' : 'Próximo'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
