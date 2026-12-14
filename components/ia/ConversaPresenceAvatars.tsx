'use client'

import type { IaPresencePeer } from '@/lib/ia/conversa-realtime'

type Props = {
  peers: IaPresencePeer[]
  isLight?: boolean
}

export function ConversaPresenceAvatars({ peers, isLight = false }: Props) {
  if (!peers.length) return null
  const visiveis = peers.slice(0, 5)
  const extra = peers.length - visiveis.length

  return (
    <div className="flex items-center -space-x-2" aria-label="Pessoas nesta conversa">
      {visiveis.map((p) => {
        const inicial = (p.name || '?').trim().charAt(0).toUpperCase() || '?'
        return (
          <div
            key={p.user_id}
            title={p.name || 'Usuário'}
            className="w-7 h-7 rounded-full border-2 overflow-hidden flex items-center justify-center text-[10px] font-semibold"
            style={{
              borderColor: isLight ? '#f8f8f8' : '#0a0a0a',
              background: isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.12)',
              color: isLight ? '#18213A' : '#F5F0E6',
            }}
          >
            {p.selfie_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.selfie_url} alt="" className="w-full h-full object-cover" />
            ) : (
              inicial
            )}
          </div>
        )
      })}
      {extra > 0 ? (
        <div
          className="w-7 h-7 rounded-full border-2 flex items-center justify-center text-[10px] font-medium"
          style={{
            borderColor: isLight ? '#f8f8f8' : '#0a0a0a',
            background: 'rgba(212,175,55,0.2)',
            color: '#D4AF37',
          }}
        >
          +{extra}
        </div>
      ) : null}
    </div>
  )
}
