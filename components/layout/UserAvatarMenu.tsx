'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { LogOut, Moon, Settings, Sun, UserRound } from 'lucide-react'
import { useOfficeScope } from '@/components/office/OfficeProvider'
import { useEscapeKey } from '@/lib/use-escape-key'
import {
  THEME_MENU_OPTIONS,
  themeMenuLabel,
  type ThemePreference,
} from '@/lib/theme-preference'

type Props = {
  isLight: boolean
  initials: string
  name?: string | null
  email?: string | null
  logoUrl?: string | null
  showCadastroDot?: boolean
  themePref: ThemePreference
  onThemeChange: (pref: ThemePreference) => void
  onSignOut: () => void | Promise<void>
  /** 'header' = canto superior; 'sidebar' = rodapé do menu */
  variant?: 'header' | 'sidebar'
  collapsed?: boolean
  roleLabel?: string
}

export function UserAvatarMenu({
  isLight,
  initials,
  name,
  email,
  logoUrl,
  showCadastroDot,
  themePref,
  onThemeChange,
  onSignOut,
  variant = 'header',
  collapsed = false,
  roleLabel = 'Advogado',
}: Props) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const { currentOffice, accessible, selectedOfficeId } = useOfficeScope()

  const escritorioAtual =
    currentOffice?.nome ||
    accessible.find((o) => o.id === selectedOfficeId)?.nome ||
    accessible[0]?.nome ||
    'Pessoal'

  useEscapeKey(open, () => setOpen(false))

  useEffect(() => {
    if (!open) return
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  const avatarBtn = (
    <button
      type="button"
      aria-label="Perfil"
      aria-expanded={open}
      onClick={() => setOpen((s) => !s)}
      className={
        variant === 'header'
          ? 'relative w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs transition-all hover:scale-105 overflow-hidden'
          : 'relative w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs flex-shrink-0 overflow-hidden transition-all hover:scale-105'
      }
      style={{
        background: logoUrl ? '#fff' : 'linear-gradient(135deg, #D4AF37, #B8941F)',
        color: '#000',
        border: logoUrl ? '1px solid rgba(212,175,55,0.3)' : 'none',
      }}
    >
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      ) : (
        initials
      )}
      {showCadastroDot && (
        <span
          className="absolute top-0 right-0 w-2.5 h-2.5 rounded-full"
          style={{
            background: '#D9A21B',
            boxShadow: `0 0 0 2px ${isLight ? '#FFFFFF' : '#14120C'}`,
          }}
          aria-label="Cadastro incompleto"
        />
      )}
    </button>
  )

  const menu = open && (
    <div
      className={`absolute z-50 w-64 rounded-2xl p-4 max-h-[calc(100vh-7rem)] overflow-y-auto ${
        variant === 'sidebar' ? 'left-0 bottom-14' : 'right-0 top-12'
      }`}
      style={{
        background: isLight ? '#FFFFFF' : '#141410',
        border: isLight ? '1px solid #EDEDED' : '1px solid rgba(212,175,55,0.2)',
        boxShadow: isLight
          ? '0 10px 30px rgba(0,0,0,0.10)'
          : '0 12px 40px rgba(0,0,0,0.6)',
      }}
      role="menu"
    >
      <div
        className="flex items-center gap-3 mb-3 pb-3"
        style={{ borderBottom: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.06)' }}
      >
        <div
          className="w-11 h-11 rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0 overflow-hidden"
          style={{
            background: logoUrl ? '#fff' : 'linear-gradient(135deg, #D4AF37, #B8941F)',
            color: '#000',
            border: logoUrl ? '1px solid rgba(212,175,55,0.3)' : 'none',
          }}
        >
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          ) : (
            initials
          )}
        </div>
        <div className="min-w-0">
          <div className="text-sm font-bold truncate" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
            {name || 'Advogado'}
          </div>
          <div className="text-[10px] truncate" style={{ color: isLight ? '#6B7280' : '#666' }}>
            {email || '—'}
          </div>
        </div>
      </div>

      <div className="space-y-1 text-xs mb-3">
        <div className="flex justify-between gap-2">
          <span style={{ color: isLight ? '#6B7280' : '#666' }}>Escritório</span>
          <span className="truncate text-right" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
            {escritorioAtual}
          </span>
        </div>
      </div>

      <div
        className="pt-2 mb-1 space-y-0.5"
        style={{ borderTop: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.06)' }}
      >
        <Link
          href="/configuracoes?tab=pessoal"
          onClick={() => setOpen(false)}
          className="flex items-center gap-2 w-full px-3 py-2 rounded-lg text-xs transition-colors duration-200 border border-transparent hover:border-[rgba(212,175,55,0.25)] hover:bg-[rgba(212,175,55,0.08)]"
          style={{ color: isLight ? '#374151' : '#aaa' }}
          role="menuitem"
        >
          <UserRound size={14} /> Meu perfil
        </Link>

        <div
          className="px-3 py-1.5 text-[10px] font-bold tracking-wide uppercase"
          style={{ color: isLight ? '#9E9E9E' : '#666' }}
        >
          Tema: {themeMenuLabel(themePref)}
        </div>
        {THEME_MENU_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => onThemeChange(opt.id)}
            className="flex items-center gap-2 w-full px-3 py-2 rounded-lg text-xs transition-colors duration-200 border border-transparent hover:border-[rgba(212,175,55,0.25)] hover:bg-[rgba(212,175,55,0.08)]"
            style={{
              color: themePref === opt.id ? '#D4AF37' : isLight ? '#374151' : '#aaa',
              background: themePref === opt.id ? 'rgba(212,175,55,0.08)' : 'transparent',
            }}
            role="menuitem"
          >
            {opt.id === 'light' ? (
              <Sun size={14} />
            ) : opt.id === 'dark' ? (
              <Moon size={14} />
            ) : (
              <Settings size={14} />
            )}
            {opt.label}
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={async () => {
          setOpen(false)
          await onSignOut()
        }}
        className="flex items-center gap-2 w-full px-3 py-2 rounded-lg text-xs transition-colors duration-200 border border-transparent hover:border-[rgba(239,68,68,0.25)] hover:bg-red-500/10"
        style={{ color: isLight ? '#DC2626' : '#EF4444' }}
        role="menuitem"
      >
        <LogOut size={14} /> Sair
      </button>
    </div>
  )

  if (variant === 'sidebar') {
    return (
      <div
        ref={rootRef}
        className={`relative mx-2 mb-3 rounded-2xl flex items-center ${
          collapsed ? 'justify-center p-2' : 'gap-2.5 p-2.5'
        }`}
        style={{
          background: isLight ? '#FFFFFF' : 'rgba(255,255,255,0.02)',
          border: isLight ? '1px solid #EDEDED' : 'none',
        }}
      >
        {avatarBtn}
        {!collapsed && (
          <button
            type="button"
            onClick={() => setOpen((s) => !s)}
            className="flex-1 min-w-0 text-left"
          >
            <div className="text-xs font-bold text-white truncate">{name}</div>
            <div className="text-[9px] truncate" style={{ color: '#666' }}>
              {roleLabel}
            </div>
          </button>
        )}
        {menu}
      </div>
    )
  }

  return (
    <div className="relative" ref={rootRef}>
      {avatarBtn}
      {menu}
    </div>
  )
}
