'use client'

import { useState } from 'react'
import Link from 'next/link'
import { MapPin } from 'lucide-react'
import { FadeUp } from '@/components/motion/Stagger'
import { MOTION_STAGGER_MAX } from '@/lib/motion'
import { pathPerfilAdvogado } from '@/lib/slug-advogado'
import { urlFotoPerfil } from '@/lib/selfie/upload'
import { useSelfieSrc } from '@/lib/selfie/useSelfieSrc'
import { iniciaisNome } from '@/lib/nome-exibicao'

type Adv = {
  id: string
  name: string | null
  oab_number: string | null
  oab_uf: string | null
  specialty?: string | null
  office_name?: string | null
  city?: string | null
  estado?: string | null
  logo_url?: string | null
  selfie_url?: string | null
}

function AdvogadoFoto({ adv }: { adv: Adv }) {
  const raw = urlFotoPerfil(adv.selfie_url, adv.logo_url)
  const src = useSelfieSrc(raw)
  const [failed, setFailed] = useState(false)
  const showImg = Boolean(src) && !failed
  const initials = iniciaisNome(adv.name || '') || '?'

  return (
    <div
      className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 overflow-hidden relative"
      style={{
        background: showImg ? '#fff' : 'linear-gradient(135deg, #D4AF37, #B8941F)',
      }}
    >
      <span aria-hidden className="absolute inset-0 flex items-center justify-center text-black font-black text-sm">
        {initials}
      </span>
      {showImg ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src!}
          alt={adv.name || ''}
          style={{ width: '100%', height: '100%', objectFit: 'cover', position: 'relative', zIndex: 1 }}
          onError={() => setFailed(true)}
        />
      ) : null}
    </div>
  )
}

export function AdvogadosGrid({ advogados }: { advogados: Adv[] }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {advogados.map((adv, i) => {
        return (
        <FadeUp key={adv.id} index={Math.min(i, MOTION_STAGGER_MAX - 1)}>
          <Link
            href={pathPerfilAdvogado(adv.name || 'advogado', adv.oab_number || '')}
            className="block p-5 rounded-2xl transition-all hover:scale-[1.02]"
            style={{
              background: 'rgba(255,255,255,0.03)',
              border: '1px solid rgba(255,255,255,0.08)',
              backdropFilter: 'blur(10px)',
            }}
          >
            <div className="flex items-start gap-3 mb-3">
              <AdvogadoFoto adv={adv} />
              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-bold text-white truncate">{adv.name}</h3>
                <span
                  className="text-[10px] px-2 py-0.5 rounded-full"
                  style={{ background: 'rgba(212,175,55,0.12)', color: '#D4AF37' }}
                >
                  OAB/{adv.oab_uf} {adv.oab_number}
                </span>
              </div>
            </div>
            {adv.specialty && (
              <p className="text-xs text-gray-400 mb-1">📚 {adv.specialty}</p>
            )}
            {adv.office_name && (
              <p className="text-xs text-gray-500 mb-1">🏛 {adv.office_name}</p>
            )}
            {(adv.city || adv.estado) && (
              <div className="flex items-center gap-1 text-[10px] text-gray-600">
                <MapPin size={10} /> {[adv.city, adv.estado].filter(Boolean).join(' — ')}
              </div>
            )}
            <div
              className="mt-3 pt-3 flex items-center justify-between"
              style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}
            >
              <span className="text-[10px] text-gray-600">Ver perfil completo</span>
              <span style={{ color: '#D4AF37' }}>→</span>
            </div>
          </Link>
        </FadeUp>
        )
      })}
    </div>
  )
}
