'use client'

import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  autoUpdate,
  flip,
  offset,
  shift,
  useFloating,
} from '@floating-ui/react'
import { MessageSquare, Shield, ShieldOff, Trash2, User, X } from 'lucide-react'
import { PersonAvatar } from '@/components/avatar/PersonAvatar'
import { rotuloPapel } from '@/lib/papeis/rotulos'
import { formatarNome } from '@/lib/texto'

export type ContactCardMember = {
  id: string
  name: string
  cargo: string | null
  email?: string | null
  logo_url?: string | null
  roleCor?: string | null
  roleNome?: string | null
  isOwner?: boolean
  /** Unidade / escritório do membro */
  unidade?: string | null
}

export type ContactCardAdminActions = {
  /** O membro alvo já é admin do grupo */
  targetIsAdmin: boolean
  onToggleAdmin: () => void
  onRemoveFromGroup: () => void
}

type Props = {
  member: ContactCardMember
  meId: string | null
  isMobile: boolean
  isLight: boolean
  /** Elemento âncora (participante clicado) para popover no desktop. */
  anchorEl: HTMLElement | null
  onClose: () => void
  onConversar: (userId: string) => void
  onVerPerfil: (userId: string) => void
  /** Ações de admin do grupo (omitir no Geral ou se o viewer não for admin). */
  adminActions?: ContactCardAdminActions | null
}

function AvatarGrande({
  nome,
  logo,
  cor,
  roleNome,
  isOwner,
  surfaceColor,
}: {
  nome: string
  logo?: string | null
  cor?: string | null
  roleNome?: string | null
  isOwner?: boolean
  surfaceColor: string
}) {
  return (
    <PersonAvatar
      name={nome}
      src={logo}
      size={80}
      roleCor={cor}
      roleNome={roleNome}
      isOwner={isOwner}
      surfaceColor={surfaceColor}
    />
  )
}

export function ContactCard({
  member,
  meId,
  isMobile,
  isLight,
  anchorEl,
  onClose,
  onConversar,
  onVerPerfil,
  adminActions = null,
}: Props) {
  const [montado, setMontado] = useState(false)
  const isSelf = !!meId && member.id === meId
  const text = isLight ? '#1E1E1E' : '#F5F5F5'
  const muted = isLight ? '#6B6B6B' : '#9A9A9A'
  const border = isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)'
  const surface = isLight ? '#FFFFFF' : '#161616'

  const virtualReference = useMemo(() => {
    if (!anchorEl) return null
    return {
      getBoundingClientRect: () => anchorEl.getBoundingClientRect(),
      contextElement: anchorEl,
    }
  }, [anchorEl])

  const { refs, floatingStyles } = useFloating({
    open: !isMobile,
    placement: 'left-start',
    strategy: 'fixed',
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(8),
      flip({
        fallbackPlacements: ['left', 'right-start', 'right', 'top-start', 'bottom-start'],
        padding: 8,
      }),
      shift({ padding: 8 }),
    ],
  })

  useEffect(() => {
    setMontado(true)
  }, [])

  useEffect(() => {
    if (isMobile || !virtualReference) return
    refs.setReference(virtualReference)
  }, [isMobile, virtualReference, refs])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    if (isMobile) return
    const onDown = (e: MouseEvent) => {
      const floating = refs.floating.current
      if (!floating) return
      const target = e.target as Node
      if (floating.contains(target)) return
      if (anchorEl && anchorEl.contains(target)) return
      onClose()
    }
    window.addEventListener('mousedown', onDown)
    return () => window.removeEventListener('mousedown', onDown)
  }, [isMobile, onClose, refs.floating, anchorEl])

  const body = (
    <>
      <div className="flex items-start gap-3">
        <AvatarGrande
          nome={formatarNome(member.name) || member.name}
          logo={member.logo_url}
          cor={member.roleCor}
          roleNome={rotuloPapel(member.roleNome || member.cargo) || member.roleNome || member.cargo}
          isOwner={member.isOwner}
          surfaceColor={surface}
        />
        <div className="min-w-0 flex-1 pt-0.5">
          <div className="text-[15px] font-semibold truncate" style={{ color: text }}>
            {formatarNome(member.name) || member.name}
            {isSelf ? ' (você)' : ''}
          </div>
          {rotuloPapel(member.roleNome || member.cargo) && (
            <div className="text-[12px] mt-0.5 truncate" style={{ color: '#D4AF37' }}>
              {rotuloPapel(member.roleNome || member.cargo)}
            </div>
          )}
          {member.email && (
            <div className="text-[12px] mt-1 truncate" style={{ color: muted }}>
              {member.email}
            </div>
          )}
          {member.unidade && (
            <div className="text-[12px] mt-1 truncate" style={{ color: muted }}>
              {member.unidade}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          className="inline-flex items-center justify-center w-8 h-8 rounded-full hover:bg-black/5"
          style={{ color: muted }}
        >
          <X size={16} />
        </button>
      </div>

      <div className="flex flex-col gap-2 mt-4">
        {!isSelf && (
          <button
            type="button"
            onClick={() => onConversar(member.id)}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold"
            style={{ background: '#D4AF37', color: '#1A1A1A' }}
          >
            <MessageSquare size={16} />
            Conversar em privado
          </button>
        )}
        <button
          type="button"
          onClick={() => onVerPerfil(member.id)}
          className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium"
          style={{
            background: isLight ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)',
            color: text,
            border: `1px solid ${border}`,
          }}
        >
          <User size={16} />
          Ver perfil
        </button>

        {adminActions && !isSelf && (
          <>
            <button
              type="button"
              onClick={adminActions.onToggleAdmin}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium"
              style={{
                background: isLight ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)',
                color: text,
                border: `1px solid ${border}`,
              }}
            >
              {adminActions.targetIsAdmin ? <ShieldOff size={16} /> : <Shield size={16} />}
              {adminActions.targetIsAdmin ? 'Remover admin' : 'Tornar admin'}
            </button>
            <button
              type="button"
              onClick={adminActions.onRemoveFromGroup}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium"
              style={{
                background: 'rgba(239,68,68,0.1)',
                color: '#F87171',
                border: '1px solid rgba(239,68,68,0.25)',
              }}
            >
              <Trash2 size={16} />
              Remover do grupo
            </button>
          </>
        )}
      </div>
    </>
  )

  if (!montado) return null

  if (isMobile) {
    return createPortal(
      <div
        className="fixed inset-0 z-[120] flex flex-col justify-end"
        role="dialog"
        aria-modal="true"
        data-marple-fixed-actions
        data-contact-card
      >
        <button
          type="button"
          className="absolute inset-0 bg-black/45"
          aria-label="Fechar cartão"
          onClick={onClose}
        />
        <div
          className="relative z-10 w-full rounded-t-2xl px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl animate-in slide-in-from-bottom duration-200"
          style={{ background: surface, borderTop: `1px solid ${border}` }}
        >
          <div
            className="mx-auto mb-3 h-1 w-10 rounded-full"
            style={{ background: isLight ? 'rgba(0,0,0,0.15)' : 'rgba(255,255,255,0.2)' }}
          />
          {body}
        </div>
      </div>,
      document.body
    )
  }

  return createPortal(
    <div
      ref={refs.setFloating}
      className="z-[120] rounded-2xl p-4 shadow-2xl"
      role="dialog"
      aria-modal="true"
      data-marple-fixed-actions
      data-contact-card
      style={{
        ...floatingStyles,
        width: 300,
        maxWidth: 'calc(100vw - 16px)',
        background: surface,
        border: `1px solid ${border}`,
      }}
    >
      {body}
    </div>,
    document.body
  )
}
