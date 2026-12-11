'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ChevronDown } from 'lucide-react'
import { OfficeSelector } from '@/components/office/OfficeSelector'
import { useEscapeKey } from '@/lib/use-escape-key'

export type TopNavItem = {
  href: string
  label: string
  tour?: string
}

type Props = {
  /** Itens sempre tentados na barra (Dashboard…Ajustes). */
  primary: TopNavItem[]
  /** Itens que ficam em "Mais ▾" (Minha Equipe, Tarefas, etc.). */
  mais: TopNavItem[]
  pathname: string
  isLight: boolean
}

/**
 * Menu do topo: primários na linha + seletor de Escritório após Petição.
 * Secundários sempre em "Mais ▾". Se a largura não couber, overflow dos
 * primários também cai em Mais.
 */
export function TopNavLinks({ primary, mais, pathname, isLight }: Props) {
  const wrapRef = useRef<HTMLElement>(null)
  const measureRef = useRef<HTMLDivElement>(null)
  const [visibleCount, setVisibleCount] = useState(primary.length)
  const [maisOpen, setMaisOpen] = useState(false)
  const maisRef = useRef<HTMLDivElement>(null)

  useEscapeKey(maisOpen, () => setMaisOpen(false))

  useEffect(() => {
    if (!maisOpen) return
    function onDoc(e: MouseEvent) {
      if (!maisRef.current?.contains(e.target as Node)) setMaisOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [maisOpen])

  useLayoutEffect(() => {
    const wrap = wrapRef.current
    const measure = measureRef.current
    if (!wrap || !measure) return

    function recalc() {
      if (!wrap || !measure) return
      const available = wrap.clientWidth
      const kids = Array.from(measure.querySelectorAll<HTMLElement>('[data-measure-item]'))
      if (!kids.length) {
        setVisibleCount(primary.length)
        return
      }

      const officeEl = measure.querySelector<HTMLElement>('[data-measure-office]')
      const officeW = officeEl ? officeEl.offsetWidth + 4 : 0
      const needMaisAlways = mais.length > 0
      const maisBtnWidth = 88
      const gap = 4
      let used = officeW
      let count = 0

      for (let i = 0; i < kids.length; i++) {
        const w = kids[i]!.offsetWidth
        const next = used + (count > 0 || officeW > 0 ? gap : 0) + w
        const remainingPrimary = kids.length - (i + 1)
        const needMais = needMaisAlways || remainingPrimary > 0
        const limit = needMais ? available - maisBtnWidth - gap : available
        if (next <= limit) {
          used = next
          count = i + 1
        } else {
          break
        }
      }

      if (count === 0 && kids.length > 0 && kids[0]!.offsetWidth + officeW <= available) {
        count = 1
      }
      setVisibleCount(Math.min(count, primary.length))
    }

    recalc()
    const ro = new ResizeObserver(() => recalc())
    ro.observe(wrap)
    window.addEventListener('resize', recalc)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', recalc)
    }
  }, [primary, mais.length])

  const visible = primary.slice(0, visibleCount)
  const overflowPrimary = primary.slice(visibleCount)
  const dropdownItems = [...overflowPrimary, ...mais]
  const officeAfterHref = '/agentes'
  const showOfficeInBar =
    visible.some((i) => i.href === officeAfterHref) ||
    overflowPrimary.some((i) => i.href === officeAfterHref) ||
    // Petição filtrada por módulo: ainda mostra o seletor na barra
    !primary.some((i) => i.href === officeAfterHref)

  return (
    <nav
      ref={wrapRef}
      className={`marple-top-nav hidden md:flex items-center gap-1 flex-1 min-w-0 ${
        maisOpen ? 'overflow-visible' : 'overflow-hidden'
      }`}
      aria-label="Menu principal"
    >
      <div
        ref={measureRef}
        aria-hidden
        className="absolute left-0 top-0 flex items-center gap-1 whitespace-nowrap"
        style={{ visibility: 'hidden', pointerEvents: 'none', height: 0, overflow: 'hidden' }}
      >
        {primary.map((item) => (
          <span
            key={`m-${item.href}`}
            data-measure-item
            className="px-2.5 xl:px-4 py-2 text-sm font-medium whitespace-nowrap"
          >
            {item.label}
          </span>
        ))}
        <span data-measure-office className="inline-flex px-2.5 py-1.5 text-xs">
          Escritório ▾
        </span>
      </div>

      {visible.map((item) => {
        const active = pathname === item.href
        const afterPeticao = item.href === officeAfterHref
        return (
          <span key={item.href} className="contents">
            <Link
              href={item.href}
              data-tour={item.tour}
              className={`marple-nav-item px-2.5 xl:px-4 py-2 rounded-full text-sm font-medium transition-all duration-200 whitespace-nowrap flex-shrink-0 ${
                active ? 'marple-nav-item--active' : ''
              }`}
              style={{
                background: active
                  ? 'linear-gradient(135deg, rgba(212,175,55,0.25), rgba(212,175,55,0.1))'
                  : 'transparent',
                color: active ? '#D4AF37' : '#999',
              }}
            >
              {item.label}
            </Link>
            {afterPeticao ? <OfficeSelector isLight={isLight} compactBelow="xl" /> : null}
          </span>
        )
      })}

      {/* Petição no overflow ou sem Petição no primary: seletor na linha */}
      {showOfficeInBar && !visible.some((i) => i.href === officeAfterHref) && (
        <OfficeSelector isLight={isLight} compactBelow="xl" />
      )}

      {dropdownItems.length > 0 && (
        <div ref={maisRef} className="relative flex-shrink-0">
          <button
            type="button"
            className="marple-nav-item px-2.5 py-2 rounded-full text-sm font-medium whitespace-nowrap flex items-center gap-0.5"
            style={{ color: '#999' }}
            onClick={() => setMaisOpen((v) => !v)}
            aria-expanded={maisOpen}
            aria-haspopup="menu"
          >
            Mais <ChevronDown size={14} />
          </button>
          {maisOpen && (
            <div
              role="menu"
              className="absolute left-0 top-full mt-2 z-[80] min-w-[200px] max-h-[min(70vh,420px)] overflow-y-auto rounded-2xl py-2 shadow-xl"
              style={{
                background: isLight ? '#FFFFFF' : 'rgba(24,22,16,0.98)',
                border: isLight ? '1px solid #EDEDED' : '1px solid rgba(212,175,55,0.25)',
              }}
            >
              {dropdownItems.map((item) => {
                const active = pathname === item.href
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    role="menuitem"
                    data-tour={item.tour}
                    onClick={() => setMaisOpen(false)}
                    className={`marple-nav-item block px-4 py-2.5 text-sm font-medium whitespace-nowrap ${
                      active ? 'marple-nav-item--active' : ''
                    }`}
                    style={{
                      background: active
                        ? isLight
                          ? '#FFF8E7'
                          : 'rgba(212,175,55,0.12)'
                        : 'transparent',
                      color: active ? '#D4AF37' : isLight ? '#1E1E1E' : '#ddd',
                    }}
                  >
                    {item.label}
                  </Link>
                )
              })}
            </div>
          )}
        </div>
      )}
    </nav>
  )
}
