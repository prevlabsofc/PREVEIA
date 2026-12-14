'use client'

import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname, useRouter } from 'next/navigation'
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  FileText,
  LayoutDashboard,
  Menu,
  X,
} from 'lucide-react'

const NAV = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { href: '/admin/relatorios', label: 'Relatórios', icon: BarChart3 },
  { href: '/admin/curso', label: 'Curso', icon: BookOpen },
  { href: '/admin/modelos-prontos', label: 'Modelos prontos', icon: FileText },
]

/**
 * Shell lateral mínimo para subpáginas admin (/curso, /relatorios)
 * — mesmo visual sticky do painel principal.
 */
export function AdminNavShell({
  children,
  title,
}: {
  children: ReactNode
  title: string
}) {
  const pathname = usePathname()
  const router = useRouter()
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <div
      className="flex min-h-[100dvh] h-[100dvh] overflow-hidden admin-theme-root"
      style={{ background: '#0A0A0A' }}
    >
      <aside
        className={`fixed top-0 left-0 z-50 flex flex-col transition-transform duration-300 ${
          menuOpen ? 'translate-x-0' : '-translate-x-full'
        } lg:translate-x-0`}
        style={{
          width: 240,
          background: '#111',
          borderRight: '1px solid #1A1A1A',
          margin: '0.75rem',
          borderRadius: 24,
          height: 'calc(100dvh - 1.5rem)',
          maxHeight: 'calc(100dvh - 1.5rem)',
        }}
      >
        <div className="flex-shrink-0 flex items-center gap-2.5 px-5 py-5">
          <div
            style={{
              borderRadius: 10,
              width: 40,
              height: 40,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              overflow: 'hidden',
              background: 'rgba(212,175,55,0.1)',
            }}
          >
            <Image src="/logo.png" alt="Marple" width={40} height={40} className="object-contain" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-black text-lg leading-none">
              <span className="text-white">Mar</span>
              <span className="text-gradient-gold">ple</span>
            </div>
            <div className="text-[7px] tracking-[0.25em] text-gray-500 mt-0.5">PAINEL ADMIN</div>
          </div>
          <button
            type="button"
            className="lg:hidden"
            onClick={() => setMenuOpen(false)}
            style={{ color: '#666' }}
            aria-label="Fechar menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 pb-3">
          <p className="px-3 mb-2 text-[9px] font-bold tracking-[0.2em]" style={{ color: '#555' }}>
            NAVEGAÇÃO
          </p>
          <div className="space-y-0.5">
            {NAV.map((item) => {
              const Icon = item.icon
              const active = item.exact
                ? pathname === item.href
                : pathname === item.href || pathname.startsWith(`${item.href}/`)
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200"
                  style={{
                    background: active
                      ? 'linear-gradient(to right, rgba(212,175,55,0.12), transparent)'
                      : 'transparent',
                    color: active ? '#D4AF37' : '#666',
                  }}
                >
                  <Icon size={17} /> {item.label}
                </Link>
              )
            })}
          </div>
          <button
            type="button"
            onClick={() => router.push('/admin')}
            className="mt-4 w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-medium"
            style={{ color: '#888' }}
          >
            <ArrowLeft size={14} /> Voltar ao painel
          </button>
        </nav>
      </aside>

      {menuOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden"
          style={{ background: 'rgba(0,0,0,0.55)' }}
          onClick={() => setMenuOpen(false)}
        />
      )}

      <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-y-auto overscroll-contain lg:ml-[264px]">
        <header
          className="sticky top-0 z-30 flex items-center gap-4 px-4 sm:px-8 py-4 flex-shrink-0"
          style={{
            background: 'rgba(10,10,10,0.92)',
            backdropFilter: 'blur(8px)',
            borderBottom: '1px solid rgba(255,255,255,0.06)',
          }}
        >
          <button
            type="button"
            className="lg:hidden flex items-center justify-center w-9 h-9 rounded-xl"
            onClick={() => setMenuOpen(true)}
            aria-label="Abrir menu"
            style={{ color: '#888', background: 'rgba(255,255,255,0.04)' }}
          >
            <Menu size={18} />
          </button>
          <h1 className="text-lg font-bold text-white">{title}</h1>
        </header>
        <div className="flex-1 p-4 sm:p-6 md:p-8">{children}</div>
      </div>
    </div>
  )
}
