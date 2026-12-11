'use client'

import { useEffect, useRef } from 'react'
import { MessageSquare, User, X } from 'lucide-react'
import { iniciaisNome } from '@/lib/nome-exibicao'

export type ContactCardMember = {
  id: string
  name: string
  cargo: string | null
  email?: string | null
  logo_url?: string | null
  roleCor?: string | null
}

type Props = {
  member: ContactCardMember
  meId: string | null
  isMobile: boolean
  isLight: boolean
  /** Âncora para popover no desktop (botão/avatar clicado). */
  anchorRect: DOMRect | null
  onClose: () => void
  onConversar: (userId: string) => void
  onVerPerfil: (userId: string) => void
}

function AvatarMini({
  nome,
  logo,
  size,
  cor,
}: {
  nome: string
  logo?: string | null
  size: number
  cor?: string | null
}) {
  const bg = cor || '#D4AF37'
  return (
    <div
      className="rounded-full flex items-center justify-center font-bold flex-shrink-0 overflow-hidden"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.32,
        background: logo ? '#fff' : `linear-gradient(135deg, ${bg}, #B8941F)`,
        color: '#000',
        border: logo ? '1px solid rgba(212,175,55,0.25)' : 'none',
      }}
    >
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logo} alt={nome} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      ) : (
        iniciaisNome(nome) || '?'
      )}
    </div>
  )
}

export function ContactCard({
  member,
  meId,
  isMobile,
  isLight,
  anchorRect,
  onClose,
  onConversar,
  onVerPerfil,
}: Props) {
  const panelRef = useRef<HTMLDivElement>(null)
  const isSelf = !!meId && member.id === meId
  const text = isLight ? '#1E1E1E' : '#F5F5F5'
  const muted = isLight ? '#6B6B6B' : '#9A9A9A'
  const border = isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)'
  const surface = isLight ? '#FFFFFF' : '#161616'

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
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) onClose()
    }
    window.addEventListener('mousedown', onDown)
    return () => window.removeEventListener('mousedown', onDown)
  }, [isMobile, onClose])

  const body = (
    <>
      <div className="flex items-start gap-3">
        <AvatarMini nome={member.name} logo={member.logo_url} size={56} cor={member.roleCor} />
        <div className="min-w-0 flex-1 pt-0.5">
          <div className="text-[15px] font-semibold truncate" style={{ color: text }}>
            {member.name}
            {isSelf ? ' (você)' : ''}
          </div>
          {member.cargo && (
            <div className="text-[12px] mt-0.5 truncate" style={{ color: '#D4AF37' }}>
              {member.cargo}
            </div>
          )}
          {member.email && (
            <div className="text-[12px] mt-1 truncate" style={{ color: muted }}>
              {member.email}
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
      </div>
    </>
  )

  if (isMobile) {
    return (
      <div className="fixed inset-0 z-[80] flex flex-col justify-end" role="dialog" aria-modal="true">
        <button
          type="button"
          className="absolute inset-0 bg-black/45"
          aria-label="Fechar cartão"
          onClick={onClose}
        />
        <div
          ref={panelRef}
          className="relative z-10 rounded-t-2xl px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl animate-in slide-in-from-bottom duration-200"
          style={{ background: surface, borderTop: `1px solid ${border}` }}
        >
          <div
            className="mx-auto mb-3 h-1 w-10 rounded-full"
            style={{ background: isLight ? 'rgba(0,0,0,0.15)' : 'rgba(255,255,255,0.2)' }}
          />
          {body}
        </div>
      </div>
    )
  }

  // Desktop popover — posiciona perto do âncora, com clamp na viewport
  const pad = 8
  const width = 300
  let top = 80
  let left = 80
  if (anchorRect) {
    top = anchorRect.bottom + pad
    left = Math.min(
      Math.max(pad, anchorRect.left),
      typeof window !== 'undefined' ? window.innerWidth - width - pad : anchorRect.left
    )
    if (typeof window !== 'undefined' && top + 220 > window.innerHeight) {
      top = Math.max(pad, anchorRect.top - 220 - pad)
    }
  }

  return (
    <div className="fixed inset-0 z-[80]" role="dialog" aria-modal="true">
      <div
        ref={panelRef}
        className="absolute rounded-2xl p-4 shadow-2xl"
        style={{
          top,
          left,
          width,
          background: surface,
          border: `1px solid ${border}`,
        }}
      >
        {body}
      </div>
    </div>
  )
}
