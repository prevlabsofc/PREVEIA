'use client'

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

export type ScrollPillItem = {
  id: string
  label: string
  icon?: ReactNode
}

type Props = {
  items: ScrollPillItem[]
  value: string
  onChange: (id: string) => void
  isLight?: boolean
  className?: string
  'aria-label'?: string
  /** No mobile estreito, usa select nativo além da rolagem. */
  mobileSelect?: boolean
}

/**
 * Abas em linha com scroll horizontal, fade nas bordas, setas ‹ ›
 * e scrollIntoView da aba ativa.
 */
export function ScrollPills({
  items,
  value,
  onChange,
  isLight = false,
  className = '',
  'aria-label': ariaLabel = 'Filtros',
  mobileSelect = true,
}: Props) {
  const scrollerRef = useRef<HTMLDivElement | null>(null)
  const [canLeft, setCanLeft] = useState(false)
  const [canRight, setCanRight] = useState(false)

  const updateOverflow = useCallback(() => {
    const el = scrollerRef.current
    if (!el) return
    const max = el.scrollWidth - el.clientWidth
    setCanLeft(el.scrollLeft > 4)
    setCanRight(max - el.scrollLeft > 4)
  }, [])

  useEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    updateOverflow()
    el.addEventListener('scroll', updateOverflow, { passive: true })
    const ro = new ResizeObserver(updateOverflow)
    ro.observe(el)
    return () => {
      el.removeEventListener('scroll', updateOverflow)
      ro.disconnect()
    }
  }, [updateOverflow, items.length])

  useEffect(() => {
    const root = scrollerRef.current
    if (!root) return
    const active = root.querySelector<HTMLElement>(`[data-pill-id="${CSS.escape(value)}"]`)
    active?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
    requestAnimationFrame(updateOverflow)
  }, [value, updateOverflow])

  function scrollByDir(dir: -1 | 1) {
    const el = scrollerRef.current
    if (!el) return
    el.scrollBy({ left: dir * Math.max(160, el.clientWidth * 0.55), behavior: 'smooth' })
  }

  const fadeLeft = isLight
    ? 'linear-gradient(to right, #F8F8F8, transparent)'
    : 'linear-gradient(to right, #050505, transparent)'
  const fadeRight = isLight
    ? 'linear-gradient(to left, #F8F8F8, transparent)'
    : 'linear-gradient(to left, #050505, transparent)'

  return (
    <div className={['relative', className].filter(Boolean).join(' ')}>
      {mobileSelect && (
        <label className="sr-only" htmlFor="scroll-pills-select">
          {ariaLabel}
        </label>
      )}
      {mobileSelect && (
        <select
          id="scroll-pills-select"
          className="md:hidden w-full h-10 px-3 rounded-[var(--radius-md,12px)] text-sm mb-2 appearance-none"
          style={{
            background: isLight ? '#fff' : 'rgba(255,255,255,0.04)',
            border: isLight ? '1px solid #E0E0E0' : '1px solid rgba(255,255,255,0.1)',
            color: isLight ? '#1E1E1E' : '#eee',
          }}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label={ariaLabel}
        >
          {items.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      )}

      <div className={`relative ${mobileSelect ? 'hidden md:block' : ''}`}>
        {canLeft && (
          <button
            type="button"
            aria-label="Abas anteriores"
            onClick={() => scrollByDir(-1)}
            className="absolute left-0 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full flex items-center justify-center"
            style={{
              background: isLight ? 'rgba(255,255,255,0.95)' : 'rgba(20,20,20,0.92)',
              border: isLight ? '1px solid #E0E0E0' : '1px solid rgba(255,255,255,0.12)',
              color: '#D4AF37',
              boxShadow: '0 2px 8px rgba(0,0,0,0.12)',
            }}
          >
            <ChevronLeft size={16} />
          </button>
        )}
        {canRight && (
          <button
            type="button"
            aria-label="Próximas abas"
            onClick={() => scrollByDir(1)}
            className="absolute right-0 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full flex items-center justify-center"
            style={{
              background: isLight ? 'rgba(255,255,255,0.95)' : 'rgba(20,20,20,0.92)',
              border: isLight ? '1px solid #E0E0E0' : '1px solid rgba(255,255,255,0.12)',
              color: '#D4AF37',
              boxShadow: '0 2px 8px rgba(0,0,0,0.12)',
            }}
          >
            <ChevronRight size={16} />
          </button>
        )}

        {canLeft && (
          <div
            className="pointer-events-none absolute left-0 top-0 bottom-0 w-10 z-[5]"
            style={{ background: fadeLeft }}
            aria-hidden
          />
        )}
        {canRight && (
          <div
            className="pointer-events-none absolute right-0 top-0 bottom-0 w-10 z-[5]"
            style={{ background: fadeRight }}
            aria-hidden
          />
        )}

        <div
          ref={scrollerRef}
          role="tablist"
          aria-label={ariaLabel}
          className={[
            'flex gap-2 overflow-x-auto overscroll-x-contain flex-nowrap',
            'pb-0.5 px-1 scroll-smooth',
            'marple-tabs-scroll',
          ].join(' ')}
        >
          {items.map((item) => {
            const active = value === item.id
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-pill-id={item.id}
                onClick={() => onChange(item.id)}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full text-sm font-medium whitespace-nowrap flex-shrink-0 transition-colors"
                style={{
                  background: active
                    ? 'linear-gradient(135deg, rgba(212,175,55,0.22), rgba(212,175,55,0.08))'
                    : isLight
                      ? 'rgba(0,0,0,0.03)'
                      : 'rgba(255,255,255,0.04)',
                  color: active ? '#D4AF37' : isLight ? '#5E5E5E' : '#888',
                  border: active
                    ? '1px solid rgba(212,175,55,0.35)'
                    : isLight
                      ? '1px solid rgba(0,0,0,0.06)'
                      : '1px solid rgba(255,255,255,0.08)',
                }}
              >
                {item.icon}
                {item.label}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
