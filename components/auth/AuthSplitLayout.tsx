'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { Bot, FileStack, PenLine } from 'lucide-react'

type Props = {
  children: ReactNode
  /** Exibe logo no topo do formulário (mobile / tablet). No desktop o logo fica no painel. */
  showMobileLogo?: boolean
}

function MarpleWordmark({ size = 40, light = false }: { size?: number; light?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div
        style={{
          width: size,
          height: size,
          borderRadius: 12,
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/logo.png"
          alt="Marple"
          style={{ width: '100%', height: '100%', objectFit: 'contain' }}
        />
      </div>
      <span className="text-2xl font-black tracking-tight">
        <span style={{ color: light ? '#1E1E1E' : '#fff' }}>Mar</span>
        <span className="text-gradient-gold">ple</span>
      </span>
    </div>
  )
}

const BENEFICIOS = [
  {
    icon: Bot,
    text: '31 agentes especializados',
  },
  {
    icon: PenLine,
    text: 'Preenchimento automático pelo cliente',
  },
  {
    icon: FileStack,
    text: 'PDF e DOCX com sua identidade',
  },
] as const

function PetitionPreviewMock() {
  return (
    <div
      className="relative w-full max-w-md mx-auto mt-8 rounded-2xl overflow-hidden"
      style={{
        background: 'linear-gradient(160deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0.02) 100%)',
        border: '1px solid rgba(212,175,55,0.22)',
        boxShadow:
          '0 24px 60px rgba(0,0,0,0.45), 0 0 40px rgba(212,175,55,0.08), inset 0 1px 0 rgba(255,255,255,0.12)',
      }}
      aria-hidden="true"
    >
      <div
        className="flex items-center gap-2 px-4 py-3"
        style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', background: 'rgba(0,0,0,0.25)' }}
      >
        <div className="flex gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full" style={{ background: '#5E5E5E' }} />
          <span className="w-2.5 h-2.5 rounded-full" style={{ background: '#5E5E5E' }} />
          <span className="w-2.5 h-2.5 rounded-full" style={{ background: '#5E5E5E' }} />
        </div>
        <span className="text-[11px] font-medium ml-2" style={{ color: '#A0A0A0' }}>
          Petição · Aposentadoria por Tempo
        </span>
        <span
          className="ml-auto text-[10px] font-bold px-2 py-0.5 rounded-md"
          style={{ background: 'rgba(212,175,55,0.15)', color: '#D4AF37' }}
        >
          Rascunho
        </span>
      </div>

      <div className="p-5 space-y-3">
        <div className="h-2.5 w-2/3 rounded" style={{ background: 'rgba(212,175,55,0.45)' }} />
        <div className="h-2 w-full rounded" style={{ background: 'rgba(255,255,255,0.12)' }} />
        <div className="h-2 w-[92%] rounded" style={{ background: 'rgba(255,255,255,0.1)' }} />
        <div className="h-2 w-[85%] rounded" style={{ background: 'rgba(255,255,255,0.08)' }} />
        <div className="pt-2 grid grid-cols-3 gap-2">
          {['Qualificação', 'Fatos', 'Pedidos'].map((label) => (
            <div
              key={label}
              className="rounded-xl px-2 py-3 text-center"
              style={{
                background: 'rgba(255,255,255,0.04)',
                border: '1px solid rgba(255,255,255,0.08)',
              }}
            >
              <div
                className="mx-auto mb-2 h-1.5 w-8 rounded"
                style={{ background: 'rgba(212,175,55,0.35)' }}
              />
              <span className="text-[10px]" style={{ color: '#888' }}>
                {label}
              </span>
            </div>
          ))}
        </div>
        <div
          className="mt-1 rounded-xl p-3 flex items-center justify-between"
          style={{
            background: 'linear-gradient(135deg, rgba(212,175,55,0.18), rgba(212,175,55,0.05))',
            border: '1px solid rgba(212,175,55,0.25)',
          }}
        >
          <div>
            <div className="text-[11px] font-semibold" style={{ color: '#F0D060' }}>
              Geração concluída
            </div>
            <div className="text-[10px]" style={{ color: '#999' }}>
              PDF · DOCX prontos para revisão
            </div>
          </div>
          <div
            className="text-[10px] font-bold px-2.5 py-1 rounded-lg"
            style={{ background: '#D4AF37', color: '#1a1400' }}
          >
            Baixar
          </div>
        </div>
      </div>
    </div>
  )
}

function BrandPanel() {
  return (
    <aside
      className="relative hidden lg:flex lg:w-[55%] flex-col justify-between overflow-hidden px-10 xl:px-14 py-12"
      style={{ background: '#070707' }}
    >
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `
            radial-gradient(ellipse 70% 55% at 20% 15%, rgba(212,175,55,0.16) 0%, transparent 55%),
            radial-gradient(ellipse 50% 45% at 85% 80%, rgba(212,175,55,0.08) 0%, transparent 50%),
            radial-gradient(ellipse 40% 30% at 50% 100%, rgba(212,175,55,0.05) 0%, transparent 60%)
          `,
        }}
      />
      <div
        className="pointer-events-none absolute -right-24 top-1/3 w-80 h-80 rounded-full blur-3xl opacity-30"
        style={{ background: 'rgba(212,175,55,0.25)' }}
      />

      <div className="relative z-10">
        <MarpleWordmark size={44} />
        <p
          className="mt-3 text-[11px] font-bold tracking-[0.22em]"
          style={{ color: 'rgba(212,175,55,0.85)' }}
        >
          INTELIGÊNCIA JURÍDICA PREVIDENCIÁRIA
        </p>
      </div>

      <div className="relative z-10 mt-10 flex-1 flex flex-col justify-center max-w-lg">
        <motion.h2
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: 'easeOut' }}
          className="text-[2rem] xl:text-[2.35rem] font-black leading-[1.15] text-white"
        >
          Petições previdenciárias{' '}
          <span className="text-gradient-gold">prontas em minutos</span>
        </motion.h2>

        <ul className="mt-8 space-y-3.5">
          {BENEFICIOS.map(({ icon: Icon, text }, i) => (
            <motion.li
              key={text}
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.15 + i * 0.08, duration: 0.4 }}
              className="flex items-center gap-3"
            >
              <span
                className="flex items-center justify-center shrink-0 rounded-xl"
                style={{
                  width: 36,
                  height: 36,
                  background: 'rgba(212,175,55,0.12)',
                  border: '1px solid rgba(212,175,55,0.28)',
                  color: '#D4AF37',
                }}
              >
                <Icon size={16} strokeWidth={2.2} />
              </span>
              <span className="text-sm font-medium" style={{ color: '#D0D0D0' }}>
                {text}
              </span>
            </motion.li>
          ))}
        </ul>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35, duration: 0.5 }}
        >
          <PetitionPreviewMock />
        </motion.div>
      </div>

      <p className="relative z-10 mt-8 text-xs" style={{ color: '#666' }}>
        © {new Date().getFullYear()} Marple · Auxílio jurídico com revisão humana
      </p>
    </aside>
  )
}

/**
 * Layout split para login/registro.
 * Desktop (≥1024): painel de marca ~55% + formulário ~45%.
 * Mobile/tablet: só formulário com logo no topo.
 */
export function AuthSplitLayout({ children, showMobileLogo = true }: Props) {
  const [isLight, setIsLight] = useState(false)

  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  return (
    <div
      className="min-h-screen flex"
      style={{ background: isLight ? '#F7F7F7' : '#050505' }}
      data-auth-light={isLight ? '1' : '0'}
    >
      <BrandPanel />

      <main
        className="relative flex-1 lg:w-[45%] flex flex-col items-center justify-center px-4 sm:px-8 py-10 overflow-y-auto"
        style={{
          background: isLight ? '#F7F7F7' : '#050505',
        }}
      >
        <div
          className="pointer-events-none absolute inset-0 lg:hidden"
          style={{
            background: isLight
              ? 'radial-gradient(ellipse 70% 50% at 50% 0%, rgba(212,175,55,0.06) 0%, transparent 60%)'
              : 'radial-gradient(ellipse 70% 50% at 50% 0%, rgba(212,175,55,0.1) 0%, transparent 60%)',
          }}
        />

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
          className="relative z-10 w-full max-w-[440px]"
        >
          {showMobileLogo && (
            <div className="flex lg:hidden flex-col items-center mb-7">
              <MarpleWordmark size={42} light={isLight} />
              <p className="mt-2 text-xs" style={{ color: isLight ? '#6B6B6B' : '#888' }}>
                Inteligência Jurídica com IA
              </p>
            </div>
          )}
          {children}
        </motion.div>
      </main>
    </div>
  )
}

/** Hook leve para páginas de auth sincronizarem com o tema. */
export function useAuthTheme() {
  const [isLight, setIsLight] = useState(false)
  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])
  return isLight
}
