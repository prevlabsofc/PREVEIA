'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createClientComponentClient } from '@/lib/supabase/client'
import { subscribeChatUnreadBadge } from '@/lib/chat-unread-realtime'
import { CHAT_UNREAD_REFRESH_EVENT } from '@/lib/chat-unread-events'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  Building2,
  CheckSquare,
  Clock,
  CreditCard,
  FileText,
  Headphones,
  LayoutGrid,
  LogOut,
  MessageSquare,
  Moon,
  MoreHorizontal,
  Scale,
  Settings,
  Sparkles,
  Sun,
  Users,
  Briefcase,
  BookOpen,
  BookTemplate,
  Wallet,
  X,
} from 'lucide-react'
import {
  filtrarPorModulos,
  type ModulosAtivos,
} from '@/lib/modulos-escritorio'
import { useEscapeKey } from '@/lib/use-escape-key'
import {
  THEME_MENU_OPTIONS,
  themeMenuLabel,
  type ThemePreference,
} from '@/lib/theme-preference'

type Props = {
  isLight: boolean
  modulosAtivos: ModulosAtivos | null
  verFinanceiro?: boolean
  onOpenSupport: () => void
  onSignOut: () => void
  tarefasAbertas?: number
  chatNaoLidas?: number
  themePreference?: ThemePreference
  onThemeChange?: (pref: ThemePreference) => void
}

const PRIMARY = [
  { id: 'inicio', href: '/dashboard', label: 'Início', icon: LayoutGrid },
  { id: 'ia', href: '/ia', label: 'Marple IA', icon: Sparkles },
  { id: 'peticao', href: '/agentes', label: 'Petição', icon: FileText },
  { id: 'clientes', href: '/clientes', label: 'Clientes', icon: Users },
] as const

export function MobileBottomNav({
  isLight,
  modulosAtivos,
  verFinanceiro = false,
  onOpenSupport,
  onSignOut,
  tarefasAbertas = 0,
  chatNaoLidas = 0,
  themePreference = 'system',
  onThemeChange,
}: Props) {
  const pathname = usePathname()
  const router = useRouter()
  const reduce = useReducedMotion()
  const [maisOpen, setMaisOpen] = useState(false)

  useEscapeKey(maisOpen, () => setMaisOpen(false))

  useEffect(() => {
    setMaisOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!maisOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [maisOpen])

  const maisItems = useMemo(() => {
    const raw = [
      { href: '/equipe', icon: Briefcase, label: 'Minha Equipe' },
      { href: '/tarefas', icon: CheckSquare, label: 'Tarefas', badge: tarefasAbertas },
      { href: '/chat', icon: MessageSquare, label: 'Chat Interno', badge: chatNaoLidas },
      { href: '/documentos', icon: FileText, label: 'Documentos' },
      { href: '/modelos', icon: BookTemplate, label: 'Modelos' },
      ...(verFinanceiro
        ? [{ href: '/financeiro', icon: Wallet, label: 'Financeiro' }]
        : []),
      { href: '/processos', icon: Scale, label: 'Processos' },
      { href: '/prazos', icon: Clock, label: 'Prazos' },
      { href: '/contratos', icon: FileText, label: 'Contrato de Honorários' },
      { href: '/jurisprudencia', icon: BookOpen, label: 'Jurisprudência' },
      { href: '/assinatura', icon: CreditCard, label: 'Planos' },
      { href: '/escritorio', icon: Building2, label: 'Escritório' },
      { href: '/institucional', icon: Building2, label: 'Institucional' },
      { href: '/configuracoes', icon: Settings, label: 'Configurações' },
    ]
    return filtrarPorModulos(raw, modulosAtivos)
  }, [modulosAtivos, verFinanceiro, tarefasAbertas, chatNaoLidas])

  const activePrimary = useMemo(() => {
    if (maisOpen) return 'mais'
    for (const item of PRIMARY) {
      if (item.href === '/dashboard') {
        if (pathname === '/dashboard') return item.id
        continue
      }
      if (pathname === item.href || pathname.startsWith(`${item.href}/`)) return item.id
    }
    return null
  }, [pathname, maisOpen])

  const barBg = isLight ? '#FFFFFF' : '#16181D'
  const barBorder = isLight ? '1px solid rgba(0,0,0,0.06)' : '1px solid rgba(255,255,255,0.08)'
  const muted = isLight ? '#6B6457' : '#9CA3AF'
  const activeBg = isLight ? 'rgba(217,162,27,0.16)' : 'rgba(217,162,27,0.18)'
  const activeText = isLight ? '#8A6508' : '#E8C56A'
  const sheetBg = isLight ? '#FBF7EE' : '#0F1115'
  const sheetCard = isLight ? '#FFFFFF' : '#16181D'

  const go = useCallback(
    (href: string) => {
      setMaisOpen(false)
      router.push(href)
    },
    [router],
  )

  return (
    <>
      <nav
        className="marple-mobile-bottom-nav md:hidden fixed z-[55] left-3 right-3"
        style={{
          bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))',
        }}
        aria-label="Navegação principal"
      >
        <div
          className="flex items-stretch justify-between gap-0.5 px-1.5 py-1.5 rounded-[28px]"
          style={{
            background: barBg,
            border: barBorder,
            boxShadow: isLight
              ? '0 8px 28px rgba(24,33,58,0.12)'
              : '0 10px 32px rgba(0,0,0,0.45)',
          }}
        >
          {PRIMARY.map((item) => {
            const Icon = item.icon
            const active = activePrimary === item.id
            const tourMobile =
              item.id === 'inicio'
                ? 'mobile-inicio'
                : item.id === 'ia'
                  ? 'mobile-ia'
                  : item.id === 'peticao'
                    ? 'mobile-peticao'
                    : item.id === 'clientes'
                      ? 'mobile-clientes'
                      : undefined
            return (
              <Link
                key={item.id}
                href={item.href}
                data-tour={tourMobile}
                className="flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-2xl transition-colors"
                style={{
                  background: active ? activeBg : 'transparent',
                  color: active ? activeText : muted,
                }}
                aria-current={active ? 'page' : undefined}
              >
                <Icon size={18} strokeWidth={active ? 2.25 : 1.75} />
                <span className="text-[10px] font-semibold leading-none truncate max-w-full">
                  {item.label}
                </span>
              </Link>
            )
          })}
          <button
            type="button"
            onClick={() => setMaisOpen(true)}
            data-tour="mobile-mais"
            className="relative flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-2xl transition-colors"
            style={{
              background: activePrimary === 'mais' || maisOpen ? activeBg : 'transparent',
              color: activePrimary === 'mais' || maisOpen ? activeText : muted,
            }}
            aria-label="Mais opções"
            aria-expanded={maisOpen}
          >
            <MoreHorizontal size={18} strokeWidth={maisOpen ? 2.25 : 1.75} />
            <span className="text-[10px] font-semibold leading-none">Mais</span>
            {(tarefasAbertas > 0 || chatNaoLidas > 0) && (
              <span
                className="absolute top-1 right-[18%] min-w-[16px] h-4 px-1 rounded-full text-[9px] font-bold flex items-center justify-center"
                style={{ background: '#D9A21B', color: '#18213A' }}
              >
                {tarefasAbertas + chatNaoLidas > 99
                  ? '99+'
                  : tarefasAbertas + chatNaoLidas}
              </span>
            )}
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {maisOpen && (
          <>
            <motion.button
              type="button"
              aria-label="Fechar"
              className="md:hidden fixed inset-0 z-[60]"
              style={{ background: 'rgba(0,0,0,0.45)' }}
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMaisOpen(false)}
            />
            <motion.div
              className="md:hidden fixed inset-x-0 bottom-0 z-[61] rounded-t-3xl overflow-hidden"
              style={{
                background: sheetBg,
                maxHeight: 'min(78dvh, 640px)',
                paddingBottom: 'env(safe-area-inset-bottom, 0px)',
              }}
              initial={reduce ? false : { y: '100%' }}
              animate={{ y: 0 }}
              exit={reduce ? undefined : { y: '100%' }}
              transition={{ type: 'spring', stiffness: 380, damping: 36 }}
              role="dialog"
              aria-modal="true"
              aria-label="Mais opções"
            >
              <div className="flex items-center justify-between px-5 pt-4 pb-2">
                <div>
                  <div
                    className="mx-auto mb-3 h-1 w-10 rounded-full md:hidden"
                    style={{ background: isLight ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.15)' }}
                  />
                  <h2
                    className="text-base font-bold"
                    style={{ color: isLight ? '#18213A' : '#F5F0E6' }}
                  >
                    Mais
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setMaisOpen(false)}
                  className="w-9 h-9 rounded-full flex items-center justify-center"
                  style={{
                    color: muted,
                    background: isLight ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)',
                  }}
                  aria-label="Fechar"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="px-4 pb-4 overflow-y-auto" style={{ maxHeight: 'calc(min(78dvh, 640px) - 4rem)' }}>
                {onThemeChange && (
                  <div
                    className="mb-3 p-3 rounded-2xl"
                    style={{
                      background: sheetCard,
                      border: isLight
                        ? '1px solid rgba(0,0,0,0.05)'
                        : '1px solid rgba(255,255,255,0.06)',
                    }}
                  >
                    <div className="text-[11px] font-semibold mb-2" style={{ color: muted }}>
                      Tema: {themeMenuLabel(themePreference)}
                    </div>
                    <div className="flex gap-1.5">
                      {THEME_MENU_OPTIONS.map((opt) => {
                        const active = themePreference === opt.id
                        const Icon = opt.id === 'light' ? Sun : opt.id === 'dark' ? Moon : Settings
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onThemeChange(opt.id)}
                            className="flex-1 flex flex-col items-center gap-1 py-2 px-1 rounded-xl text-[10px] font-medium"
                            style={{
                              background: active ? activeBg : 'transparent',
                              color: active ? activeText : muted,
                              border: active
                                ? '1px solid rgba(217,162,27,0.35)'
                                : isLight
                                  ? '1px solid rgba(0,0,0,0.06)'
                                  : '1px solid rgba(255,255,255,0.08)',
                            }}
                          >
                            <Icon size={16} />
                            {opt.id === 'system' ? 'Auto' : opt.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
                <div className="grid grid-cols-4 gap-2">
                  {maisItems.map((item) => {
                    const Icon = item.icon
                    const active =
                      pathname === item.href || pathname.startsWith(`${item.href}/`)
                    const badge = 'badge' in item ? Number(item.badge || 0) : 0
                    return (
                      <button
                        key={item.href}
                        type="button"
                        onClick={() => go(item.href)}
                        className="relative flex flex-col items-center gap-1.5 p-2.5 rounded-2xl transition-colors"
                        style={{
                          background: active ? activeBg : sheetCard,
                          border: isLight
                            ? '1px solid rgba(0,0,0,0.05)'
                            : '1px solid rgba(255,255,255,0.06)',
                        }}
                      >
                        <Icon
                          size={20}
                          style={{ color: active ? activeText : isLight ? '#18213A' : '#E5E7EB' }}
                        />
                        <span
                          className="text-[10px] font-medium text-center leading-tight"
                          style={{ color: active ? activeText : muted }}
                        >
                          {item.label}
                        </span>
                        {badge > 0 && (
                          <span
                            className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-bold flex items-center justify-center"
                            style={{ background: '#D9A21B', color: '#18213A' }}
                          >
                            {badge > 99 ? '99+' : badge}
                          </span>
                        )}
                      </button>
                    )
                  })}

                  <button
                    type="button"
                    onClick={() => {
                      setMaisOpen(false)
                      onOpenSupport()
                    }}
                    className="flex flex-col items-center gap-1.5 p-2.5 rounded-2xl"
                    style={{
                      background: sheetCard,
                      border: isLight
                        ? '1px solid rgba(0,0,0,0.05)'
                        : '1px solid rgba(255,255,255,0.06)',
                    }}
                  >
                    <Headphones size={20} style={{ color: isLight ? '#18213A' : '#E5E7EB' }} />
                    <span className="text-[10px] font-medium text-center leading-tight" style={{ color: muted }}>
                      Suporte
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMaisOpen(false)
                      onSignOut()
                    }}
                    className="flex flex-col items-center gap-1.5 p-2.5 rounded-2xl"
                    style={{
                      background: sheetCard,
                      border: isLight
                        ? '1px solid rgba(239,68,68,0.15)'
                        : '1px solid rgba(239,68,68,0.2)',
                    }}
                  >
                    <LogOut size={20} style={{ color: '#EF4444' }} />
                    <span className="text-[10px] font-medium text-center leading-tight" style={{ color: '#EF4444' }}>
                      Sair
                    </span>
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  )
}

/** Contagens para badges da barra mobile. Sem polling; Realtime compartilhado. */
export function useMobileNavBadges() {
  const [tarefasAbertas, setTarefasAbertas] = useState(0)
  const [chatNaoLidas, setChatNaoLidas] = useState(0)

  useEffect(() => {
    let cancelled = false
    let unsubRealtime: (() => void) | null = null

    async function loadChatCount() {
      const { syncChatUnreadFromRpc, getChatUnreadTotal } = await import(
        '@/lib/chat-unread-counter'
      )
      await syncChatUnreadFromRpc(true)
      if (!cancelled) setChatNaoLidas(getChatUnreadTotal())
    }

    let lastTasksSync = 0
    async function loadTarefas() {
      const res = await fetch('/api/tarefas/badge', { credentials: 'include' })
      if (!res.ok) return
      const json = (await res.json()) as { abertas?: number }
      if (!cancelled) setTarefasAbertas(typeof json.abertas === 'number' ? json.abertas : 0)
      lastTasksSync = Date.now()
    }

    async function init() {
      const { subscribeBrowserAuth } = await import('@/lib/auth/browser-auth')
      const user = await new Promise<string | null>((resolve) => {
        const unsub = subscribeBrowserAuth((u) => {
          unsub()
          resolve(u?.id ?? null)
        })
      })
      if (!user || cancelled) return

      await Promise.all([loadTarefas(), loadChatCount()])

      unsubRealtime = subscribeChatUnreadBadge(user, () => {
        void import('@/lib/chat-unread-counter').then(({ getChatUnreadTotal }) => {
          if (!cancelled) setChatNaoLidas(getChatUnreadTotal())
        })
      })
    }

    void init()

    function onLocalRefresh() {
      void import('@/lib/chat-unread-counter').then(({ getChatUnreadTotal }) => {
        if (!cancelled) setChatNaoLidas(getChatUnreadTotal())
      })
    }
    window.addEventListener(CHAT_UNREAD_REFRESH_EVENT, onLocalRefresh)

    function onVisibility() {
      if (document.visibilityState !== 'visible') return
      if (Date.now() - lastTasksSync >= 60_000) void loadTarefas()
      void import('@/lib/chat-unread-counter').then(({ syncChatUnreadFromRpc, getChatUnreadTotal }) =>
        syncChatUnreadFromRpc(false).then(() => {
          if (!cancelled) setChatNaoLidas(getChatUnreadTotal())
        }),
      )
    }
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      cancelled = true
      unsubRealtime?.()
      window.removeEventListener(CHAT_UNREAD_REFRESH_EVENT, onLocalRefresh)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  return { tarefasAbertas, chatNaoLidas }
}
