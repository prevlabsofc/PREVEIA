'use client'

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type Transition,
} from 'framer-motion'
import {
  BookTemplate,
  ChevronDown,
  FileStack,
  FileText,
  FolderOpen,
  LayoutTemplate,
  Menu,
  Moon,
  Search,
  Sun,
  X,
} from 'lucide-react'
import { MarpleLogoIcon } from '@/components/brand/MarpleLogoIcon'
import { NotificationBell } from '@/components/notifications/NotificationBell'
import { UserAvatarMenu } from '@/components/layout/UserAvatarMenu'
import { useEscapeKey } from '@/lib/use-escape-key'
import {
  PETICOES_SUBMENU,
  TOP_BAR_NAV,
  resolveTopBarActiveId,
  shouldHideTopBar,
  topBarSectionLabel,
  type TopBarNavId,
} from '@/lib/layout/liquid-glass-nav'
import { themeMenuLabel, type ThemePreference } from '@/lib/theme-preference'
import type { SystemNotice } from '@/lib/system-notices'
import { isEditableTarget, hasBlockingOverlay } from '@/lib/dashboard-keyboard'

type SearchResult = {
  type: string
  label: string
  href: string
  clienteNome?: string
  trecho?: string
  arquivado?: boolean
}

type Props = {
  isLight: boolean
  themePref: ThemePreference
  onThemeToggle: () => void
  showSearch: boolean
  onShowSearchChange: (open: boolean) => void
  searchTerm: string
  searchResults: SearchResult[]
  onSearchTermChange: (term: string) => void
  onSearchSubmit: () => void
  onSearchResultClick: (result: SearchResult) => void
  showNotif: boolean
  onShowNotifChange: (open: boolean) => void
  systemNotices: SystemNotice[]
  onDismissSystemNotice: (id: string) => void
  initials: string
  name?: string | null
  email?: string | null
  logoUrl?: string | null
  showCadastroDot?: boolean
  onThemeChange: (pref: ThemePreference) => void
  onOpenSupport: () => void
  onSignOut: () => void | Promise<void>
  onOpenTabletMenu: () => void
  tarefasBadge?: number
  prazosBadge?: number
}

const SPRING: Transition = { type: 'spring', stiffness: 420, damping: 34, mass: 0.7 }
const SUB_ICONS = [FileText, FolderOpen, LayoutTemplate, BookTemplate, FileStack] as const

function glassVars(isLight: boolean, compact: boolean): CSSProperties {
  return {
    ['--lg-bg' as string]: isLight
      ? 'rgba(255,255,255,0.55)'
      : 'rgba(18,18,20,0.45)',
    ['--lg-bg-solid' as string]: isLight ? '#FFFFFF' : '#14120C',
    ['--lg-border' as string]: isLight
      ? 'rgba(255,255,255,0.35)'
      : 'rgba(255,255,255,0.12)',
    ['--lg-inset' as string]: isLight
      ? 'rgba(255,255,255,0.6)'
      : 'rgba(255,255,255,0.12)',
    ['--lg-blur' as string]: compact ? '28px' : '20px',
    ['--lg-text' as string]: isLight ? '#1A1A1A' : '#F3F3F3',
    ['--lg-muted' as string]: isLight ? '#4B5563' : '#A3A3A3',
  }
}

function NavBadge({ count, isLight }: { count: number; isLight: boolean }) {
  if (count <= 0) return null
  const label = count > 99 ? '99+' : String(count)
  return (
    <span
      className="ml-1.5 min-w-[1.1rem] h-[1.1rem] px-1 rounded-full text-[9px] font-bold inline-flex items-center justify-center"
      style={{
        background: isLight ? 'rgba(212,175,55,0.22)' : 'rgba(212,175,55,0.28)',
        color: isLight ? '#8A6508' : '#E8C56A',
      }}
    >
      {label}
    </span>
  )
}

export function LiquidGlassTopBar({
  isLight,
  themePref,
  onThemeToggle,
  showSearch,
  onShowSearchChange,
  searchTerm,
  searchResults,
  onSearchTermChange,
  onSearchSubmit,
  onSearchResultClick,
  showNotif,
  onShowNotifChange,
  systemNotices,
  onDismissSystemNotice,
  initials,
  name,
  email,
  logoUrl,
  showCadastroDot,
  onThemeChange,
  onOpenSupport,
  onSignOut,
  onOpenTabletMenu,
  tarefasBadge = 0,
  prazosBadge = 0,
}: Props) {
  const pathname = usePathname()
  const router = useRouter()
  const reduce = useReducedMotion()
  const activeId = resolveTopBarActiveId(pathname)
  const hide = shouldHideTopBar(pathname)
  const [compact, setCompact] = useState(false)
  const [hoverId, setHoverId] = useState<TopBarNavId | null>(null)
  const [peticoesOpen, setPeticoesOpen] = useState(false)
  const [mobileSheet, setMobileSheet] = useState(false)
  const [peticoesFocus, setPeticoesFocus] = useState(0)
  const barRef = useRef<HTMLElement>(null)
  const peticoesRef = useRef<HTMLDivElement>(null)
  const peticoesTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pointerRaf = useRef<number | null>(null)
  const layoutId = useId()

  const spring = reduce ? { duration: 0 } : SPRING
  const indicatorId = hoverId ?? activeId
  const ghostHover = Boolean(hoverId && hoverId !== activeId)
  const sectionLabel = topBarSectionLabel(pathname)

  useEffect(() => {
    const main = document.querySelector('.marple-dashboard-main')
    const target: HTMLElement | Window =
      main instanceof HTMLElement ? main : window

    function onScroll() {
      const top =
        target instanceof Window
          ? window.scrollY
          : (target as HTMLElement).scrollTop
      setCompact(top > 24)
    }

    onScroll()
    target.addEventListener('scroll', onScroll, { passive: true })
    return () => target.removeEventListener('scroll', onScroll)
  }, [pathname])

  useEscapeKey(peticoesOpen, () => setPeticoesOpen(false))
  useEscapeKey(mobileSheet, () => setMobileSheet(false))

  useEffect(() => {
    if (!peticoesOpen) return
    function onDoc(e: MouseEvent) {
      if (!peticoesRef.current?.contains(e.target as Node)) setPeticoesOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [peticoesOpen])

  useEffect(() => {
    if (!mobileSheet) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [mobileSheet])

  useEffect(() => {
    setPeticoesOpen(false)
    setMobileSheet(false)
  }, [pathname])

  const onPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (reduce || !barRef.current) return
      const rect = barRef.current.getBoundingClientRect()
      const x = ((e.clientX - rect.left) / rect.width) * 100
      const y = ((e.clientY - rect.top) / rect.height) * 100
      if (pointerRaf.current != null) cancelAnimationFrame(pointerRaf.current)
      pointerRaf.current = requestAnimationFrame(() => {
        if (!barRef.current) return
        barRef.current.style.setProperty('--lg-spot-x', `${x}%`)
        barRef.current.style.setProperty('--lg-spot-y', `${y}%`)
      })
    },
    [reduce],
  )

  useEffect(() => {
    return () => {
      if (pointerRaf.current != null) cancelAnimationFrame(pointerRaf.current)
      if (peticoesTimer.current) clearTimeout(peticoesTimer.current)
    }
  }, [])

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (isEditableTarget(e.target)) return
      if (hasBlockingOverlay(showSearch || showNotif || mobileSheet || peticoesOpen)) return

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        onShowNotifChange(false)
        onShowSearchChange(!showSearch)
        return
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        const item = TOP_BAR_NAV.find((n) => n.altKey === e.key)
        if (!item) return
        e.preventDefault()
        if (item.id === 'peticoes') {
          setPeticoesOpen(true)
          return
        }
        router.push(item.href)
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [
    showSearch,
    showNotif,
    mobileSheet,
    peticoesOpen,
    onShowSearchChange,
    onShowNotifChange,
    router,
  ])

  const openPeticoesSoon = () => {
    if (peticoesTimer.current) clearTimeout(peticoesTimer.current)
    peticoesTimer.current = setTimeout(() => setPeticoesOpen(true), 120)
  }
  const cancelPeticoesSoon = () => {
    if (peticoesTimer.current) clearTimeout(peticoesTimer.current)
  }

  const height = compact ? 52 : 58
  const vars = glassVars(isLight, compact)

  if (hide) return null

  const searchPanel = showSearch ? (
    <div className="absolute right-3 sm:right-4 top-[calc(100%+8px)] w-[min(22rem,calc(100vw-2rem))] z-[60]">
      <input
        autoFocus
        value={searchTerm}
        onChange={(e) => onSearchTermChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && searchTerm) onSearchSubmit()
          if (e.key === 'Escape') onShowSearchChange(false)
        }}
        placeholder="Buscar documentos, clientes, jurisprudência..."
        className="input-glass w-full px-4 text-sm"
        style={{ height: 44 }}
        spellCheck
        aria-label="Busca"
      />
      {searchResults.length > 0 && (
        <div
          className="marple-liquid-glass-panel mt-2 rounded-2xl p-2 max-h-80 overflow-auto"
          style={vars}
        >
          {searchResults.map((r, idx) => (
            <button
              key={`${r.href}-${idx}`}
              type="button"
              onClick={() => onSearchResultClick(r)}
              className="flex items-start gap-3 p-2.5 rounded-lg transition-all w-full text-left hover:bg-white/5"
            >
              <span
                className="text-[9px] px-2 py-0.5 rounded-full font-bold flex-shrink-0 mt-0.5"
                style={{
                  background:
                    r.type === 'Documento'
                      ? 'rgba(96,165,250,0.15)'
                      : 'rgba(212,175,55,0.15)',
                  color: r.type === 'Documento' ? '#60A5FA' : '#D4AF37',
                }}
              >
                {r.type}
              </span>
              <span className="min-w-0 flex-1">
                <span
                  className="block text-xs truncate"
                  style={{ color: isLight ? '#1E1E1E' : '#d1d5db' }}
                >
                  {r.label}
                </span>
                {r.clienteNome && (
                  <span
                    className="block text-[10px] truncate"
                    style={{ color: isLight ? '#6B7280' : '#888' }}
                  >
                    Cliente: {r.clienteNome}
                  </span>
                )}
                {r.trecho && (
                  <span
                    className="block text-[10px] italic truncate"
                    style={{ color: isLight ? '#9E9E9E' : '#666' }}
                  >
                    &ldquo;{r.trecho}&rdquo;
                  </span>
                )}
              </span>
              {r.arquivado && (
                <span
                  className="text-[9px] px-1.5 py-0.5 rounded-full font-bold flex-shrink-0 ml-auto mt-0.5"
                  style={{ background: 'rgba(136,136,136,0.2)', color: '#999' }}
                >
                  Arquivado
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  ) : null

  const peticoesMenu = (
    <AnimatePresence>
      {peticoesOpen && (
        <motion.div
          role="menu"
          className="marple-liquid-glass-panel absolute left-0 top-full mt-2 z-[70] min-w-[280px] rounded-2xl py-2 overflow-hidden"
          style={vars}
          initial={reduce ? false : { opacity: 0, y: 6, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduce ? undefined : { opacity: 0, y: 4, scale: 0.98 }}
          transition={spring}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setPeticoesFocus((i) => (i + 1) % PETICOES_SUBMENU.length)
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setPeticoesFocus(
                (i) => (i - 1 + PETICOES_SUBMENU.length) % PETICOES_SUBMENU.length,
              )
            } else if (e.key === 'Enter') {
              e.preventDefault()
              const item = PETICOES_SUBMENU[peticoesFocus]
              if (item) {
                setPeticoesOpen(false)
                router.push(item.href)
              }
            }
          }}
        >
          {PETICOES_SUBMENU.map((item, idx) => {
            const Icon = SUB_ICONS[idx] ?? FileText
            const focused = peticoesFocus === idx
            return (
              <Link
                key={item.href}
                href={item.href}
                role="menuitem"
                onClick={() => setPeticoesOpen(false)}
                onMouseEnter={() => setPeticoesFocus(idx)}
                className="flex items-start gap-3 px-3.5 py-2.5 mx-1 rounded-xl transition-colors"
                style={{
                  background: focused
                    ? isLight
                      ? 'rgba(212,175,55,0.12)'
                      : 'rgba(212,175,55,0.14)'
                    : 'transparent',
                  color: 'var(--lg-text)',
                }}
              >
                <Icon size={16} className="mt-0.5 flex-shrink-0" style={{ color: '#D4AF37' }} />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{item.label}</span>
                  <span
                    className="block text-[11px] mt-0.5"
                    style={{ color: 'var(--lg-muted)' }}
                  >
                    {item.description}
                  </span>
                </span>
              </Link>
            )
          })}
        </motion.div>
      )}
    </AnimatePresence>
  )

  const desktopNav = (
    <nav
      className="hidden md:flex items-center gap-0.5 flex-1 min-w-0 relative"
      aria-label="Navegação principal"
      onMouseLeave={() => setHoverId(null)}
    >
      {TOP_BAR_NAV.map((item) => {
        const active = activeId === item.id
        const showPill = indicatorId === item.id
        const badge =
          item.id === 'tarefas'
            ? tarefasBadge
            : item.id === 'prazos'
              ? prazosBadge
              : 0

        const inner = (
          <>
            {showPill && (
              <motion.span
                layoutId={`lg-active-pill-${layoutId}`}
                className={`absolute inset-0 rounded-full marple-liquid-glass-active-pill${
                  ghostHover && hoverId === item.id ? ' marple-liquid-glass-active-pill--ghost' : ''
                }`}
                transition={spring}
                aria-hidden
              />
            )}
            <span className="relative z-[1] uppercase tracking-[0.06em] text-[14px] font-semibold">
              {item.label}
            </span>
            <span className="relative z-[1]">
              <NavBadge count={badge} isLight={isLight} />
            </span>
          </>
        )

        const commonClass =
          'marple-liquid-glass-nav-item relative flex items-center px-3 xl:px-3.5 py-[7px] rounded-full whitespace-nowrap flex-shrink-0'

        if (item.id === 'peticoes') {
          return (
            <div
              key={item.id}
              ref={peticoesRef}
              className="relative"
              onMouseEnter={() => {
                setHoverId(item.id)
                openPeticoesSoon()
              }}
              onMouseLeave={() => {
                cancelPeticoesSoon()
                setHoverId(null)
              }}
            >
              <button
                type="button"
                className={commonClass}
                style={{ color: active ? (isLight ? '#8A6508' : '#E8C56A') : 'var(--lg-text)' }}
                aria-expanded={peticoesOpen}
                aria-haspopup="menu"
                aria-current={active ? 'page' : undefined}
                onClick={() => setPeticoesOpen((v) => !v)}
                onFocus={() => setHoverId(item.id)}
              >
                {inner}
              </button>
              {peticoesMenu}
            </div>
          )
        }

        return (
          <Link
            key={item.id}
            href={item.href}
            className={commonClass}
            style={{ color: active ? (isLight ? '#8A6508' : '#E8C56A') : 'var(--lg-text)' }}
            aria-current={active ? 'page' : undefined}
            onMouseEnter={() => setHoverId(item.id)}
            onFocus={() => setHoverId(item.id)}
            data-tour={
              item.id === 'institucional'
                ? 'dashboard'
                : item.id === 'marple-ia'
                  ? 'ia-geral'
                  : item.id === 'tarefas'
                    ? 'tarefas'
                    : undefined
            }
          >
            {inner}
          </Link>
        )
      })}
    </nav>
  )

  const iconBtn = (
    label: string,
    onClick: () => void,
    child: ReactNode,
    extraClass = '',
  ) => (
    <motion.button
      type="button"
      aria-label={label}
      onClick={onClick}
      whileTap={reduce ? undefined : { scale: 0.97 }}
      whileHover={reduce ? undefined : { scale: 1.06 }}
      className={`marple-liquid-glass-icon w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 ${extraClass}`}
      style={{ color: 'var(--lg-muted)' }}
    >
      {child}
    </motion.button>
  )

  const rightActions = (
    <div className="flex items-center gap-1.5 sm:gap-2 ml-auto relative flex-shrink-0">
      <div className="hidden md:flex items-center gap-1.5">
        {iconBtn('Buscar (Ctrl+K)', () => {
          onShowNotifChange(false)
          onShowSearchChange(!showSearch)
        }, <Search size={17} />)}
        {iconBtn(
          `Tema: ${themeMenuLabel(themePref)}`,
          onThemeToggle,
          <span className="marple-theme-icon relative w-[17px] h-[17px] inline-flex">
            <Sun
              size={17}
              className={`absolute inset-0 transition-all duration-300 ${
                isLight ? 'opacity-100 rotate-0 scale-100' : 'opacity-0 -rotate-90 scale-75'
              }`}
            />
            <Moon
              size={17}
              className={`absolute inset-0 transition-all duration-300 ${
                isLight ? 'opacity-0 rotate-90 scale-75' : 'opacity-100 rotate-0 scale-100'
              }`}
            />
          </span>,
        )}
      </div>

      <div className="marple-liquid-glass-icon w-9 h-9 rounded-full flex items-center justify-center">
        <NotificationBell
          isLight={isLight}
          open={showNotif}
          onOpenChange={onShowNotifChange}
          onCloseOthers={() => onShowSearchChange(false)}
          systemNotices={systemNotices}
          onDismissSystemNotice={onDismissSystemNotice}
          buttonClassName="!w-9 !h-9"
        />
      </div>

      <div className="flex items-center justify-center w-11 h-11">
        <UserAvatarMenu
          variant="header"
          isLight={isLight}
          initials={initials}
          name={name}
          email={email}
          logoUrl={logoUrl}
          showCadastroDot={showCadastroDot}
          themePref={themePref}
          onThemeChange={onThemeChange}
          avatarSize={44}
          onOpen={() => {
            onShowNotifChange(false)
            onShowSearchChange(false)
          }}
          onOpenSupport={onOpenSupport}
          onSignOut={onSignOut}
        />
      </div>

      {searchPanel}
    </div>
  )

  return (
    <>
      <header
        ref={barRef}
        className="marple-dashboard-header marple-liquid-glass-header"
        style={vars}
        onPointerMove={onPointerMove}
      >
        <div
          className="marple-liquid-glass-bar relative flex items-center gap-2 sm:gap-3 px-2.5 sm:px-3 mx-3"
          style={{
            height,
            marginTop: 'calc(12px + env(safe-area-inset-top, 0px))',
          }}
        >
          <span className="marple-liquid-glass-specular" aria-hidden />

          <button
            type="button"
            className="marple-tablet-menu-btn items-center justify-center w-9 h-9 rounded-full flex-shrink-0 relative z-[1]"
            onClick={onOpenTabletMenu}
            aria-label="Abrir menu"
            style={{ color: 'var(--lg-text)' }}
          >
            <Menu size={18} />
          </button>

          <Link
            href="/dashboard"
            className="flex items-center justify-center w-9 h-9 rounded-full flex-shrink-0 relative z-[1]"
            aria-label="Institucional"
            data-tour="dashboard"
          >
            <MarpleLogoIcon size={22} />
          </Link>

          {/* Mobile: título da seção */}
          <button
            type="button"
            className="md:hidden flex-1 min-w-0 flex items-center justify-center gap-1 rounded-full px-3 py-2 relative z-[1]"
            style={{
              color: 'var(--lg-text)',
              background: isLight ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.06)',
              border: `1px solid ${isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.1)'}`,
            }}
            onClick={() => setMobileSheet(true)}
            aria-expanded={mobileSheet}
            aria-label={`Seção atual: ${sectionLabel}`}
          >
            <span className="text-sm font-semibold truncate uppercase tracking-[0.05em]">
              {sectionLabel}
            </span>
            <ChevronDown size={14} aria-hidden />
          </button>

          {desktopNav}
          {rightActions}
        </div>
      </header>

      {/* Mobile sheet */}
      <AnimatePresence>
        {mobileSheet && (
          <>
            <motion.button
              type="button"
              aria-label="Fechar"
              className="md:hidden fixed inset-0 z-[70]"
              style={{ background: 'rgba(0,0,0,0.45)' }}
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileSheet(false)}
            />
            <motion.div
              className="md:hidden fixed inset-x-0 bottom-0 z-[71] rounded-t-3xl overflow-hidden marple-liquid-glass-panel"
              style={{
                ...vars,
                maxHeight: 'min(82dvh, 640px)',
                paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))',
              }}
              initial={reduce ? false : { y: '100%' }}
              animate={{ y: 0 }}
              exit={reduce ? undefined : { y: '100%' }}
              transition={spring}
              role="dialog"
              aria-modal="true"
              aria-label="Navegação"
            >
              <div className="flex items-center justify-between px-5 pt-4 pb-2">
                <div
                  className="mx-auto absolute left-1/2 -translate-x-1/2 top-3 h-1 w-10 rounded-full"
                  style={{
                    background: isLight ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.15)',
                  }}
                />
                <h2 className="text-base font-bold" style={{ color: 'var(--lg-text)' }}>
                  Navegação
                </h2>
                <button
                  type="button"
                  onClick={() => setMobileSheet(false)}
                  className="w-9 h-9 rounded-full flex items-center justify-center"
                  style={{ color: 'var(--lg-muted)' }}
                  aria-label="Fechar"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="px-3 pb-3 space-y-1 overflow-y-auto">
                {TOP_BAR_NAV.map((item) => {
                  const active = activeId === item.id
                  const badge =
                    item.id === 'tarefas'
                      ? tarefasBadge
                      : item.id === 'prazos'
                        ? prazosBadge
                        : 0
                  if (item.id === 'peticoes') {
                    return (
                      <div key={item.id} className="space-y-1">
                        <div
                          className="flex items-center h-14 px-4 rounded-2xl text-sm font-semibold uppercase tracking-[0.05em]"
                          style={{
                            color: active ? '#D4AF37' : 'var(--lg-text)',
                            background: active
                              ? 'rgba(212,175,55,0.12)'
                              : 'transparent',
                          }}
                        >
                          {item.label}
                          <NavBadge count={badge} isLight={isLight} />
                        </div>
                        {PETICOES_SUBMENU.map((sub) => (
                          <Link
                            key={sub.href}
                            href={sub.href}
                            onClick={() => setMobileSheet(false)}
                            className="flex flex-col justify-center min-h-12 px-5 rounded-xl"
                            style={{ color: 'var(--lg-text)' }}
                          >
                            <span className="text-sm font-medium">{sub.label}</span>
                            <span className="text-[11px]" style={{ color: 'var(--lg-muted)' }}>
                              {sub.description}
                            </span>
                          </Link>
                        ))}
                      </div>
                    )
                  }
                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      onClick={() => setMobileSheet(false)}
                      className="flex items-center h-14 px-4 rounded-2xl text-sm font-semibold uppercase tracking-[0.05em]"
                      style={{
                        color: active ? '#D4AF37' : 'var(--lg-text)',
                        background: active ? 'rgba(212,175,55,0.12)' : 'transparent',
                      }}
                    >
                      {item.label}
                      <NavBadge count={badge} isLight={isLight} />
                    </Link>
                  )
                })}

                <div
                  className="h-px my-2"
                  style={{
                    background: isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)',
                  }}
                />

                <button
                  type="button"
                  className="flex items-center gap-3 h-14 w-full px-4 rounded-2xl text-sm font-medium"
                  style={{ color: 'var(--lg-text)' }}
                  onClick={() => {
                    setMobileSheet(false)
                    onShowSearchChange(true)
                  }}
                >
                  <Search size={18} /> Busca
                </button>
                <button
                  type="button"
                  className="flex items-center gap-3 h-14 w-full px-4 rounded-2xl text-sm font-medium"
                  style={{ color: 'var(--lg-text)' }}
                  onClick={() => {
                    onThemeToggle()
                  }}
                >
                  {isLight ? <Sun size={18} /> : <Moon size={18} />} Tema
                </button>
                <button
                  type="button"
                  className="flex items-center gap-3 h-14 w-full px-4 rounded-2xl text-sm font-medium"
                  style={{ color: 'var(--lg-text)' }}
                  onClick={() => {
                    setMobileSheet(false)
                    onOpenTabletMenu()
                  }}
                >
                  Mais do menu
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  )
}
