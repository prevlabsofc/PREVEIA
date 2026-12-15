'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { subscribeChatUnreadBadge } from '@/lib/chat-unread-realtime'
import { CHAT_UNREAD_REFRESH_EVENT } from '@/lib/chat-unread-events'
import { FileText, House, Menu, Users } from 'lucide-react'
import { MarpleLogoIcon } from '@/components/brand/MarpleLogoIcon'
import { type ModulosAtivos } from '@/lib/modulos-escritorio'
import { type ThemePreference } from '@/lib/theme-preference'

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
  onOpenSidebar?: () => void
}

const PRIMARY = [
  { id: 'inicio', href: '/dashboard', label: 'Início', icon: House },
  { id: 'ia', href: '/ia', label: 'Marple IA', icon: MarpleLogoIcon },
  { id: 'gerar-peca', href: '/gerar-peca', label: 'Peças', icon: FileText },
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
  onOpenSidebar,
}: Props) {
  const pathname = usePathname()

  const activePrimary = useMemo(() => {
    for (const item of PRIMARY) {
      if (item.href === '/dashboard') {
        if (pathname === '/dashboard') return item.id
        continue
      }
      if (item.id === 'gerar-peca') {
        if (
          pathname === '/gerar-peca' ||
          pathname === '/agentes' ||
          pathname === '/modelos' ||
          pathname === '/modelos-prontos'
        ) {
          return item.id
        }
        continue
      }
      if (pathname === item.href || pathname.startsWith(`${item.href}/`)) return item.id
    }
    return null
  }, [pathname])

  const barBg = isLight ? '#FFFFFF' : '#16181D'
  const barBorder = isLight ? '1px solid rgba(0,0,0,0.06)' : '1px solid rgba(255,255,255,0.08)'
  const muted = isLight ? '#6B6457' : '#9CA3AF'
  const activeBg = isLight ? 'rgba(217,162,27,0.16)' : 'rgba(217,162,27,0.18)'
  const activeText = isLight ? '#8A6508' : '#E8C56A'
  return (
    <>
      <nav
        className="marple-mobile-bottom-nav fixed z-[55] left-3 right-3"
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
            const marcaIa = item.id === 'ia'
            const active = activePrimary === item.id
            const tourMobile =
              item.id === 'inicio'
                ? 'mobile-inicio'
                : item.id === 'ia'
                  ? 'mobile-ia'
                  : item.id === 'gerar-peca'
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
                aria-label={item.label}
              >
                {marcaIa ? (
                  <MarpleLogoIcon size={18} />
                ) : (
                  <Icon size={18} strokeWidth={active ? 2.25 : 1.75} aria-hidden />
                )}
                <span className="text-[9px] font-semibold leading-none whitespace-nowrap">
                  {item.label}
                </span>
              </Link>
            )
          })}
          <button
            type="button"
            onClick={() => onOpenSidebar?.()}
            data-tour="mobile-menu"
            className="relative flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-2xl transition-colors"
            style={{
              background: 'transparent',
              color: muted,
            }}
            aria-label="Abrir menu lateral"
          >
            <Menu size={18} strokeWidth={1.75} />
            <span className="text-[10px] font-semibold leading-none">Menu</span>
          </button>
        </div>
      </nav>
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
      // waitForBrowserAuth: subscribeBrowserAuth dispara o listener sync se já
      // ready, antes do return do unsub — `const unsub = …(() => unsub())` = TDZ.
      const { waitForBrowserAuth } = await import('@/lib/auth/browser-auth')
      const snap = await waitForBrowserAuth()
      const userId = snap.user?.id ?? null
      if (!userId || cancelled) return

      await Promise.all([loadTarefas(), loadChatCount()])

      unsubRealtime = subscribeChatUnreadBadge(userId, () => {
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
