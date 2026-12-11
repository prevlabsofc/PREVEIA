'use client'

import Link from 'next/link'
import { ArrowRight, Mail, Users } from 'lucide-react'
import type { EquipeMember, InviteRow } from '@/components/institucional/EquipeTab'
import { EntrarEmEquipePanel } from '@/components/equipe/EntrarEmEquipePanel'
import { inviteIsExpired } from '@/lib/office-invites'

type Props = {
  members: EquipeMember[]
  invites: InviteRow[]
  isLight: boolean
}

/** Resumo da etapa Equipe no Institucional — sem formulários duplicados. */
export function EquipeResumoTab({ members, invites, isLight }: Props) {
  const agora = Date.now()
  const pendentes = invites.filter(
    (i) =>
      i.status === 'pendente' &&
      !i.used &&
      !inviteIsExpired(i.status, i.expires_at, agora),
  ).length

  const title = isLight ? '#18213A' : '#F5F0E6'
  const muted = isLight ? '#6B6457' : '#9CA3AF'
  const cardBg = isLight ? '#FFFFFF' : '#16181D'
  const border = isLight ? '#EADFC4' : 'rgba(255,255,255,0.07)'

  return (
    <div className="space-y-4">
      <div
        className="rounded-2xl p-5 sm:p-6"
        style={{ background: cardBg, border: `1px solid ${border}` }}
      >
        <h3 className="text-lg font-bold mb-1" style={{ color: title }}>
          Minha Equipe
        </h3>
        <p className="text-sm mb-5" style={{ color: muted }}>
          Gerencie membros, convites e permissões na página da equipe.
        </p>

        <div className="grid grid-cols-2 gap-3 mb-5">
          <div
            className="rounded-xl p-4"
            style={{
              background: isLight ? 'rgba(217,162,27,0.08)' : 'rgba(217,162,27,0.1)',
            }}
          >
            <div className="flex items-center gap-2 mb-2" style={{ color: muted }}>
              <Users size={14} />
              <span className="text-[10px] font-bold tracking-wider uppercase">Membros</span>
            </div>
            <div className="text-3xl font-extrabold tabular-nums" style={{ color: title }}>
              {members.length}
            </div>
          </div>
          <div
            className="rounded-xl p-4"
            style={{
              background: isLight ? 'rgba(24,33,58,0.04)' : 'rgba(255,255,255,0.04)',
            }}
          >
            <div className="flex items-center gap-2 mb-2" style={{ color: muted }}>
              <Mail size={14} />
              <span className="text-[10px] font-bold tracking-wider uppercase">Convites</span>
            </div>
            <div className="text-3xl font-extrabold tabular-nums" style={{ color: title }}>
              {pendentes}
            </div>
            <div className="text-[11px] mt-1" style={{ color: muted }}>
              pendentes
            </div>
          </div>
        </div>

        <Link
          href="/equipe"
          className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-5 py-3 rounded-xl text-sm font-bold transition-opacity hover:opacity-90"
          style={{ background: '#D9A21B', color: '#18213A' }}
        >
          Abrir Minha Equipe <ArrowRight size={16} />
        </Link>
      </div>

      <div
        className="rounded-2xl p-5 sm:p-6"
        style={{ background: cardBg, border: `1px solid ${border}` }}
      >
        <EntrarEmEquipePanel isLight={isLight} compact title="Entrar em uma equipe" />
      </div>
    </div>
  )
}
