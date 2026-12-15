'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Building2,
  CreditCard,
  Gift,
  Headphones,
  LogOut,
  MessageSquare,
  Moon,
  Settings,
  Sparkles,
  Sun,
  UserRound,
  X,
} from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useAuth } from '@/components/providers/AuthProvider'
import { useOfficeScope } from '@/components/providers/OfficeProvider'
import { useEscapeKey } from '@/lib/use-escape-key'
import { pedirTutorialChat, pedirTutorialNovamente } from '@/lib/tutorial'
import {
  THEME_MENU_OPTIONS,
  themeMenuLabel,
  type ThemePreference,
} from '@/lib/theme-preference'
import { PersonAvatar } from '@/components/avatar/PersonAvatar'
import { carregarPermissoesUsuario } from '@/lib/permissions/office-roles'
import { isAllOfficesSelection } from '@/lib/office-scope'
import { NOME_CARGO_DONO, resolverAparenciaCargo } from '@/lib/role-color'
import { formatarNome } from '@/lib/texto'
import { createClientComponentClient } from '@/lib/supabase/client'
import { ReportarProblemaBotao } from '@/components/feedback/ReportarProblemaBotao'
import { useFeedback } from '@/components/feedback/FeedbackProvider'

type Props = {
  isLight: boolean
  initials: string
  name?: string | null
  email?: string | null
  logoUrl?: string | null
  /** Cadastro incompleto: "!" vermelho (não usa bolinha amarela). */
  showCadastroDot?: boolean
  themePref: ThemePreference
  onThemeChange: (pref: ThemePreference) => void
  onSignOut: () => void | Promise<void>
  onOpenSupport?: () => void
  /** Chamado ao abrir o menu (fecha outros popovers do header). */
  onOpen?: () => void
  /** 'header' = canto superior; 'sidebar' = rodapé do menu */
  variant?: 'header' | 'sidebar'
  collapsed?: boolean
  roleLabel?: string
  roleCor?: string | null
  roleNome?: string | null
  isOwner?: boolean
  /** Diâmetro do avatar no botão (header Liquid Glass = 44). */
  avatarSize?: number
}

function useIsMobileMd() {
  const [mobile, setMobile] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)')
    const apply = () => setMobile(mq.matches)
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [])
  return mobile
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
  onOpenSupport,
  onOpen,
  variant = 'header',
  collapsed = false,
  roleLabel = 'Advogado',
  roleCor = null,
  roleNome = null,
  isOwner = false,
  avatarSize,
}: Props) {
  const resolvedAvatarSize = avatarSize ?? (variant === 'header' ? 36 : 36)
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const reduce = useReducedMotion()
  const nomeExibido = formatarNome(name) || name || null
  const isMobile = useIsMobileMd()
  const { user } = useAuth()
  const userId = user?.id ?? null
  const { abrirReportarProblema } = useFeedback()
  const { currentOffice, accessible, selectedOfficeId } = useOfficeScope()
  const officeIdForPerms =
    selectedOfficeId && !isAllOfficesSelection(selectedOfficeId)
      ? selectedOfficeId
      : currentOffice?.id || null
  const [cargoAtivo, setCargoAtivo] = useState<{
    cor: string | null
    nome: string | null
    isOwner: boolean
  }>({ cor: roleCor, nome: roleNome, isOwner })

  const escritorioAtual =
    currentOffice?.nome ||
    accessible.find((o) => o.id === selectedOfficeId)?.nome ||
    accessible[0]?.nome ||
    'Pessoal'

  useEffect(() => {
    let cancelled = false
    void (async () => {
      if (!userId) return
      const supabase = createClientComponentClient()
      try {
        const perms = await carregarPermissoesUsuario(supabase, userId, officeIdForPerms)
        if (cancelled) return
        const aparencia = resolverAparenciaCargo({
          isOwner: perms.isOwner,
          roleCor: perms.role?.cor || null,
          roleNome: perms.isOwner
            ? NOME_CARGO_DONO
            : perms.role?.nome || null,
        })
        setCargoAtivo({
          cor: aparencia.cor,
          nome: aparencia.nome,
          isOwner: perms.isOwner,
        })
      } catch {
        if (!cancelled) {
          setCargoAtivo({ cor: roleCor, nome: roleNome, isOwner })
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [userId, officeIdForPerms, roleCor, roleNome, isOwner])

  const effectiveRoleCor = cargoAtivo.cor ?? roleCor
  const effectiveRoleNome = cargoAtivo.nome || roleNome || roleLabel
  const effectiveIsOwner = cargoAtivo.isOwner || isOwner

  const useSheet = variant === 'header' && isMobile

  useEscapeKey(open, () => setOpen(false))

  useEffect(() => {
    if (!open || useSheet) return
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open, useSheet])

  useEffect(() => {
    if (!open || !useSheet) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.body.classList.add('marple-drawer-open')
    return () => {
      document.body.style.overflow = prev
      document.body.classList.remove('marple-drawer-open')
    }
  }, [open, useSheet])

  const close = () => setOpen(false)

  const surfaceAvatar = isLight ? '#FFFFFF' : '#14120C'
  const avatarBtn = (
    <button
      type="button"
      aria-label="Perfil"
      aria-expanded={open}
      onClick={() => {
        setOpen((s) => {
          const next = !s
          if (next) onOpen?.()
          return next
        })
      }}
      className="relative flex items-center justify-center transition-all hover:scale-105 rounded-full"
    >
      <PersonAvatar
        name={nomeExibido}
        src={logoUrl}
        size={resolvedAvatarSize}
        roleCor={effectiveRoleCor}
        roleNome={effectiveRoleNome}
        isOwner={effectiveIsOwner}
        showCadastroIncompleto={!!showCadastroDot}
        surfaceColor={surfaceAvatar}
        initialsFallback={initials}
      />
    </button>
  )

  const itemCls =
    'flex items-center gap-2 w-full px-3 py-2 rounded-lg text-xs transition-colors duration-200 border border-transparent hover:border-[rgba(212,175,55,0.25)] hover:bg-[rgba(212,175,55,0.08)]'
  const itemColor = isLight ? '#374151' : '#aaa'
  const muted = isLight ? '#6B7280' : '#666'
  const title = isLight ? '#1E1E1E' : '#fff'
  const sheetBg = isLight ? '#FBF7EE' : '#0F1115'
  const sheetCard = isLight ? '#FFFFFF' : '#16181D'

  const menuBody = (
    <>
      <div
        className="flex items-center gap-3 mb-3 pb-3"
        style={{ borderBottom: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.06)' }}
      >
        <PersonAvatar
          name={nomeExibido}
          src={logoUrl}
          size={44}
          roleCor={effectiveRoleCor}
          roleNome={effectiveRoleNome}
          isOwner={effectiveIsOwner}
          showCadastroIncompleto={!!showCadastroDot}
          surfaceColor={isLight ? '#FFFFFF' : '#141410'}
          initialsFallback={initials}
        />
        <div className="min-w-0">
          <div className="text-sm font-bold truncate" style={{ color: title }}>
            {nomeExibido || 'Advogado'}
          </div>
          <div className="text-[10px] truncate" style={{ color: muted }}>
            {email || '—'}
          </div>
        </div>
      </div>

      <div
        className="pt-2 mb-1 space-y-0.5"
        style={{ borderTop: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.06)' }}
      >
        <Link
          href="/escritorio"
          onClick={close}
          className={itemCls}
          style={{ color: itemColor }}
          role="menuitem"
        >
          <Building2 size={14} />
          <span className="truncate">
            Escritório atual: {escritorioAtual} · Trocar
          </span>
        </Link>
        <Link
          href="/configuracoes?tab=pessoal"
          onClick={close}
          className={itemCls}
          style={{ color: itemColor }}
          role="menuitem"
        >
          <UserRound size={14} /> Meu perfil
        </Link>
        <Link
          href="/configuracoes"
          onClick={close}
          className={itemCls}
          style={{ color: itemColor }}
          role="menuitem"
        >
          <Settings size={14} /> Configurações
        </Link>
        <Link
          href="/assinatura"
          onClick={close}
          className={itemCls}
          style={{ color: itemColor }}
          role="menuitem"
        >
          <CreditCard size={14} /> Meu plano
        </Link>
        <Link
          href="/indique"
          onClick={close}
          className={itemCls}
          style={{ color: itemColor }}
          role="menuitem"
        >
          <Gift size={14} /> Indique e ganhe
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
            className={itemCls}
            style={{
              color: themePref === opt.id ? '#D4AF37' : itemColor,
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

        <button
          type="button"
          onClick={() => {
            close()
            pedirTutorialNovamente()
          }}
          className={itemCls}
          style={{ color: itemColor }}
          role="menuitem"
        >
          <Sparkles size={14} /> Rever tutorial
        </button>

        <button
          type="button"
          onClick={() => {
            close()
            router.push('/ia')
            window.setTimeout(() => pedirTutorialChat(), 700)
          }}
          className={itemCls}
          style={{ color: itemColor }}
          role="menuitem"
        >
          <MessageSquare size={14} /> Rever tutorial do chat
        </button>

        <button
          type="button"
          onClick={() => {
            close()
            onOpenSupport?.()
          }}
          className={itemCls}
          style={{ color: itemColor }}
          role="menuitem"
        >
          <Headphones size={14} /> Suporte
        </button>

        <ReportarProblemaBotao
          onClick={() => {
            close()
            abrirReportarProblema()
          }}
          className={itemCls}
          style={{ color: itemColor }}
        />
      </div>

      <button
        type="button"
        onClick={async () => {
          close()
          await onSignOut()
        }}
        className="flex items-center gap-2 w-full px-3 py-2 rounded-lg text-xs transition-colors duration-200 border border-transparent hover:border-[rgba(239,68,68,0.25)] hover:bg-red-500/10"
        style={{ color: isLight ? '#DC2626' : '#EF4444' }}
        role="menuitem"
      >
        <LogOut size={14} /> Sair
      </button>
    </>
  )

  const desktopMenu = open && !useSheet && (
    <div
      className={`absolute z-[80] w-64 rounded-2xl p-4 max-h-[calc(100vh-7rem)] overflow-y-auto ${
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
      {menuBody}
    </div>
  )

  const mobileSheet = (
    <AnimatePresence>
      {open && useSheet && (
        <>
          <motion.button
            type="button"
            aria-label="Fechar"
            className="md:hidden fixed inset-0 z-[70]"
            style={{ background: 'rgba(0,0,0,0.45)' }}
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={close}
          />
          <motion.div
            className="md:hidden fixed inset-x-0 bottom-0 z-[71] rounded-t-3xl overflow-hidden"
            style={{
              background: sheetBg,
              maxHeight: 'min(78dvh, 640px)',
              paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))',
            }}
            initial={reduce ? false : { y: '100%' }}
            animate={{ y: 0 }}
            exit={reduce ? undefined : { y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 36 }}
            role="dialog"
            aria-modal="true"
            aria-label="Menu do perfil"
          >
            <div className="flex items-center justify-between px-5 pt-4 pb-2">
              <div>
                <div
                  className="mx-auto mb-3 h-1 w-10 rounded-full"
                  style={{
                    background: isLight ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.15)',
                  }}
                />
                <h2 className="text-base font-bold" style={{ color: title }}>
                  Conta
                </h2>
              </div>
              <button
                type="button"
                onClick={close}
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
            <div
              className="px-4 overflow-y-auto overscroll-contain rounded-2xl mx-3 mb-3 p-3"
              style={{
                maxHeight: 'calc(min(78dvh, 640px) - 4.5rem)',
                paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom, 0px))',
                background: sheetCard,
                border: isLight
                  ? '1px solid rgba(0,0,0,0.05)'
                  : '1px solid rgba(255,255,255,0.06)',
              }}
            >
              {menuBody}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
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
            <div className="text-xs font-bold text-white truncate">{nomeExibido}</div>
            <div className="text-[9px] truncate" style={{ color: '#666' }}>
              {effectiveRoleNome || roleLabel}
            </div>
          </button>
        )}
        {desktopMenu}
      </div>
    )
  }

  return (
    <div className="relative" ref={rootRef}>
      {avatarBtn}
      {desktopMenu}
      {mobileSheet}
    </div>
  )
}
