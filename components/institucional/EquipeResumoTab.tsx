'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, Mail, Users } from 'lucide-react'
import type { EquipeMember, InviteRow } from '@/components/institucional/EquipeTab'
import { RoleTag } from '@/components/institucional/RoleTag'
import { EntrarEmEquipePanel } from '@/components/equipe/EntrarEmEquipePanel'
import { PersonAvatar } from '@/components/avatar/PersonAvatar'
import { RoleColorLegend } from '@/components/avatar/RoleColorLegend'
import { urlFotoPerfil } from '@/lib/selfie/upload'
import {
  ContactCard,
  type ContactCardMember,
} from '@/components/chat/ContactCard'
import { inviteIsExpired } from '@/lib/office-invites'
import { COR_CARGO_DONO, resolverCorCargo } from '@/lib/role-color'

type Props = {
  members: EquipeMember[]
  invites: InviteRow[]
  isLight: boolean
  meId?: string | null
  officeNome?: string | null
  onVerPerfil?: (lawyerId: string) => void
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

/** Dono primeiro → cargo (nivel desc) → nome. */
export function ordenarMembrosEquipe(members: EquipeMember[]): EquipeMember[] {
  return [...members].sort((a, b) => {
    const aDono = a.role === 'dono' ? 0 : 1
    const bDono = b.role === 'dono' ? 0 : 1
    if (aDono !== bDono) return aDono - bDono
    const aNivel = a.role_nivel ?? 0
    const bNivel = b.role_nivel ?? 0
    if (aNivel !== bNivel) return bNivel - aNivel
    return (a.name || '').localeCompare(b.name || '', 'pt-BR', {
      sensitivity: 'base',
    })
  })
}

function membroParaContactCard(
  m: EquipeMember,
  officeNome?: string | null,
): ContactCardMember {
  const isOwner = m.role === 'dono'
  return {
    id: m.lawyer_id,
    name: m.name || m.email || 'Sem nome',
    cargo: m.role_nome || null,
    email: m.email || null,
    logo_url: urlFotoPerfil(m.selfie_url, null),
    roleCor: resolverCorCargo({
      isOwner,
      roleCor: m.role_cor,
    }),
    roleNome: m.role_nome || null,
    isOwner,
    unidade: m.unidade || officeNome || null,
  }
}

/** Resumo da etapa Equipe no Institucional — só leitura; gestão em /equipe. */
export function EquipeResumoTab({
  members,
  invites,
  isLight,
  meId = null,
  officeNome = null,
  onVerPerfil,
}: Props) {
  const router = useRouter()
  const isMobile = useIsMobileMd()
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
  const rowBg = isLight ? '#FAFAF7' : 'rgba(255,255,255,0.03)'
  const rowBorder = isLight ? '#EDE6D4' : 'rgba(255,255,255,0.06)'
  const surfaceAvatar = isLight ? '#FFFFFF' : '#16181D'

  const ordenados = useMemo(() => ordenarMembrosEquipe(members), [members])
  const mostrarUnidade = ordenados.some((m) => !!m.unidade)

  const [contato, setContato] = useState<ContactCardMember | null>(null)
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null)

  function abrirContato(m: EquipeMember, el: HTMLElement) {
    setContato(membroParaContactCard(m, officeNome))
    setAnchorEl(el)
  }

  function fecharContato() {
    setContato(null)
    setAnchorEl(null)
  }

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
        <h3 className="text-sm font-bold mb-1" style={{ color: title }}>
          Pessoas do escritório
        </h3>
        <RoleColorLegend
          className="mb-3"
          isLight={isLight}
          roles={Array.from(
            new Map(
              members
                .filter((m) => m.role_nome && m.role !== 'dono')
                .map((m) => [
                  m.role_id || m.role_nome || '',
                  {
                    id: m.role_id || m.role_nome || '',
                    nome: m.role_nome || 'Cargo',
                    cor: resolverCorCargo({
                      isOwner: false,
                      roleCor: m.role_cor,
                    }),
                  },
                ]),
            ).values(),
          )}
        />
        <p className="text-xs mb-4" style={{ color: muted }}>
          Toque em alguém para conversar ou ver o perfil. Para mudar cargos ou
          convidar, use Abrir Minha Equipe.
        </p>

        {ordenados.length === 0 ? (
          <p className="text-sm py-4 text-center" style={{ color: muted }}>
            Nenhum membro encontrado
          </p>
        ) : (
          <ul className="space-y-2">
            {ordenados.map((m) => {
              const isOwner = m.role === 'dono'
              const roleCor = resolverCorCargo({
                isOwner,
                roleCor: isOwner ? COR_CARGO_DONO : m.role_cor,
              })
              const oab =
                m.oab_number
                  ? `OAB/${m.oab_uf || '—'} ${m.oab_number}`
                  : null
              const metaParts = [m.email, oab].filter(Boolean)

              return (
                <li key={m.lawyer_id}>
                  {/* Mobile: card empilhado */}
                  <button
                    type="button"
                    onClick={(e) => abrirContato(m, e.currentTarget)}
                    className="md:hidden w-full text-left rounded-2xl p-4 transition-opacity hover:opacity-90"
                    style={{
                      background: rowBg,
                      border: `1px solid ${rowBorder}`,
                    }}
                  >
                    <div className="flex items-center gap-3">
                      <PersonAvatar
                        name={m.name}
                        src={urlFotoPerfil(m.selfie_url, null)}
                        size={48}
                        roleCor={roleCor}
                        roleNome={m.role_nome}
                        isOwner={isOwner}
                        surfaceColor={surfaceAvatar}
                      />
                      <div className="min-w-0 flex-1">
                        <div
                          className="text-sm font-bold truncate"
                          style={{ color: title }}
                        >
                          {m.name || m.email || 'Sem nome'}
                        </div>
                        <div className="mt-1.5">
                          <RoleTag nome={m.role_nome} cor={roleCor} />
                        </div>
                        {mostrarUnidade && m.unidade ? (
                          <div
                            className="text-[11px] mt-1.5 truncate"
                            style={{ color: muted }}
                          >
                            {m.unidade}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </button>

                  {/* Desktop: linha */}
                  <button
                    type="button"
                    onClick={(e) => abrirContato(m, e.currentTarget)}
                    className="hidden md:flex w-full items-center gap-3 text-left rounded-xl px-3 py-2.5 transition-opacity hover:opacity-90"
                    style={{
                      background: rowBg,
                      border: `1px solid ${rowBorder}`,
                    }}
                  >
                    <PersonAvatar
                      name={m.name}
                      src={urlFotoPerfil(m.selfie_url, null)}
                      size={40}
                      roleCor={roleCor}
                      roleNome={m.role_nome}
                      isOwner={isOwner}
                      surfaceColor={surfaceAvatar}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className="text-sm font-bold truncate"
                          style={{ color: title }}
                        >
                          {m.name || m.email || 'Sem nome'}
                        </span>
                        <RoleTag nome={m.role_nome} cor={roleCor} />
                      </div>
                      <div className="text-xs truncate mt-0.5" style={{ color: muted }}>
                        {metaParts.join(' · ')}
                        {mostrarUnidade && m.unidade
                          ? `${metaParts.length ? ' · ' : ''}${m.unidade}`
                          : ''}
                      </div>
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <div
        className="rounded-2xl p-5 sm:p-6"
        style={{ background: cardBg, border: `1px solid ${border}` }}
      >
        <EntrarEmEquipePanel isLight={isLight} compact title="Entrar em uma equipe" />
      </div>

      {contato && (
        <ContactCard
          member={contato}
          meId={meId}
          isMobile={isMobile}
          isLight={isLight}
          anchorEl={anchorEl}
          onClose={fecharContato}
          onConversar={(userId) => {
            fecharContato()
            router.push(`/chat?para=${encodeURIComponent(userId)}`)
          }}
          onVerPerfil={(userId) => {
            fecharContato()
            onVerPerfil?.(userId)
          }}
        />
      )}
    </div>
  )
}
