'use client'

import { useCallback, useEffect, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import {
  EquipeTab,
  type EquipeMember,
  type InviteRow,
} from '@/components/institucional/EquipeTab'
import {
  MembroPerfilPanel,
  type MembroPerfil,
} from '@/components/institucional/MembroPerfilPanel'
import { EntrarEscritorioCard } from '@/components/equipe/EntrarEscritorioCard'
import { EntrarEmEquipePanel } from '@/components/equipe/EntrarEmEquipePanel'
import { PageContainer } from '@/components/layout/PageContainer'
import { legacyToOfficeRole, type Office } from '@/lib/escritorio'
import { nomeExibicao } from '@/lib/nome-exibicao'
import { type CanContext, type OfficeRoleRow } from '@/lib/permissions/can'
import {
  carregarPermissoesUsuario,
  ensureDefaultRoles,
  listarCargosEscritorio,
} from '@/lib/permissions/office-roles'
import { criarEscritorioParaDono } from '@/lib/criar-escritorio'

const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

export default function EquipePage() {
  const [loading, setLoading] = useState(true)
  const [isLight, setIsLight] = useState(false)
  const [isDono, setIsDono] = useState(false)
  const [canCtx, setCanCtx] = useState<CanContext>({ isDono: false, permissions: {} })
  const [officeId, setOfficeId] = useState<string | null>(null)
  const [officeNome, setOfficeNome] = useState('')
  const [teamName, setTeamName] = useState('Equipe')
  const [members, setMembers] = useState<EquipeMember[]>([])
  const [perfis, setPerfis] = useState<Record<string, MembroPerfil>>({})
  const [roles, setRoles] = useState<OfficeRoleRow[]>([])
  const [invites, setInvites] = useState<InviteRow[]>([])
  const [meId, setMeId] = useState<string | null>(null)
  const [perfilAberto, setPerfilAberto] = useState<string | null>(null)

  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  const load = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      setLoading(false)
      return
    }
    setMeId(user.id)

    const { data: me } = await supabase.from('lawyers').select('*').eq('id', user.id).single()
    if (!me) {
      setLoading(false)
      return
    }

    let oid = me.office_id as string | null
    setIsDono(legacyToOfficeRole(me.office_role) === 'dono')

    let precisaCriarOffice = !oid || oid === me.id
    if (oid && oid !== me.id) {
      const { data: officeExiste } = await supabase
        .from('offices')
        .select('id')
        .eq('id', oid)
        .maybeSingle()
      if (!officeExiste) precisaCriarOffice = true
    }

    if (precisaCriarOffice) {
      const { officeId: created } = await criarEscritorioParaDono(supabase, me)
      oid = created
      if (created) setIsDono(true)
    }

    if (!oid) {
      setLoading(false)
      return
    }

    setOfficeId(oid)
    await ensureDefaultRoles(supabase, oid)

    const perms = await carregarPermissoesUsuario(supabase, user.id)
    setIsDono(perms.isDono)
    setCanCtx(perms.context)

    const [{ data: office }, { data: memRows }, rolesList, { data: inviteRows }] =
      await Promise.all([
        supabase.from('offices').select('*').eq('id', oid).maybeSingle(),
        supabase
          .from('office_members')
          .select('office_id, lawyer_id, role, role_id, display_name, created_at')
          .eq('office_id', oid),
        listarCargosEscritorio(supabase, oid),
        supabase
          .from('office_invites')
          .select(
            'id, code, email, role_id, invite_type, status, expires_at, created_at, used',
          )
          .eq('office_id', oid)
          .order('created_at', { ascending: false }),
      ])

    setRoles(rolesList)
    setInvites((inviteRows || []) as InviteRow[])

    if (office) {
      setOfficeNome((office as Office).nome || '')
      setTeamName((office as Office).team_name || 'Equipe')
      const meuPapel = (memRows || []).find((m) => m.lawyer_id === user.id)
      if (meuPapel) setIsDono(meuPapel.role === 'dono')
    }

    const rolesById = new Map(rolesList.map((r) => [r.id, r]))
    const lawyerIds = (memRows || []).map((m) => m.lawyer_id)
    const perfilMap: Record<string, MembroPerfil> = {}
    const memberList: EquipeMember[] = []

    if (lawyerIds.length > 0) {
      const meta = user.user_metadata || {}
      const meuFullName =
        (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
        (typeof meta.name === 'string' && meta.name.trim()) ||
        null

      const [{ data: lawyers }, { data: oabs }, profilesRes] = await Promise.all([
        supabase
          .from('lawyers')
          .select(
            'id, name, email, whatsapp, phone, oab_number, oab_uf, selfie_url, logo_url, office_name',
          )
          .in('id', lawyerIds),
        supabase
          .from('lawyer_oabs')
          .select('lawyer_id, numero, uf, is_principal')
          .in('lawyer_id', lawyerIds),
        supabase.from('profiles').select('id, nome').in('id', lawyerIds),
      ])
      const profileNomeById = new Map<string, string>()
      if (!profilesRes.error) {
        for (const p of profilesRes.data || []) {
          if (p?.id && p?.nome) profileNomeById.set(p.id as string, String(p.nome))
        }
      }
      const byId = new Map((lawyers || []).map((l) => [l.id, l]))
      const oabsByLawyer = new Map<
        string,
        { numero: string; uf: string; principal?: boolean }[]
      >()
      for (const o of oabs || []) {
        const list = oabsByLawyer.get(o.lawyer_id) || []
        list.push({
          numero: String(o.numero || ''),
          uf: String(o.uf || ''),
          principal: !!o.is_principal,
        })
        oabsByLawyer.set(o.lawyer_id, list)
      }

      for (const m of memRows || []) {
        const l = byId.get(m.lawyer_id)
        const role = m.role_id ? rolesById.get(m.role_id) : undefined
        const isDonoMem = m.role === 'dono'
        const display = nomeExibicao({
          display_name: m.display_name,
          nome: (l as { nome?: string | null } | undefined)?.nome,
          name: l?.name,
          email: l?.email,
          office_name: office?.nome || l?.office_name,
          profile_nome: profileNomeById.get(m.lawyer_id) || null,
          full_name: m.lawyer_id === user.id ? meuFullName : null,
        })
        let roleNome: string
        if (isDonoMem) {
          roleNome = role?.nome || 'CEO / Dono'
        } else if (
          role &&
          !role.is_system &&
          role.nome &&
          role.nome.toLowerCase() !== 'ceo / dono' &&
          role.nome.toLowerCase() !== 'dono'
        ) {
          roleNome = role.nome
        } else {
          roleNome = 'Advogado'
        }
        memberList.push({
          lawyer_id: m.lawyer_id,
          role: isDonoMem ? 'dono' : 'advogado',
          role_id: m.role_id || null,
          role_nome: roleNome,
          role_cor: role?.cor || null,
          name: display,
          email: l?.email || '',
          oab_number: l?.oab_number || '',
          oab_uf: l?.oab_uf || '',
        })
        perfilMap[m.lawyer_id] = {
          lawyer_id: m.lawyer_id,
          name: l?.name || '',
          display_name: m.display_name || null,
          email: l?.email || '',
          whatsapp: l?.whatsapp || l?.phone || null,
          selfie_url: l?.selfie_url || null,
          logo_url: l?.logo_url || null,
          oab_number: l?.oab_number || '',
          oab_uf: l?.oab_uf || '',
          oabs: oabsByLawyer.get(m.lawyer_id) || [],
          role: isDonoMem ? 'dono' : 'advogado',
          role_id: m.role_id || null,
          role_nome: roleNome,
          role_cor: role?.cor || null,
          joined_at: m.created_at || null,
          office_nome: office?.nome || null,
          team_name: (office as Office | null)?.team_name || null,
        }
      }
    }

    setMembers(memberList)
    setPerfis(perfilMap)
    setLoading(false)
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  if (loading) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center">
        <div
          className="w-8 h-8 rounded-full border-2 animate-spin"
          style={{ borderColor: '#D4AF37', borderTopColor: 'transparent' }}
        />
      </div>
    )
  }

  if (!officeId || !meId) {
    return (
      <PageContainer title={<>Minha <span className="text-gradient-gold">Equipe</span></>}>
        <EntrarEscritorioCard isLight={isLight} />
      </PageContainer>
    )
  }

  return (
    <PageContainer
      title={<>Minha <span className="text-gradient-gold">Equipe</span></>}
      subtitle="Membros, convites e permissões do escritório."
    >
      <EntrarEmEquipePanel
        isLight={isLight}
        title="Entrar em uma equipe"
        onAccepted={() => void load()}
      />

      <EquipeTab
        supabase={supabase}
        officeId={officeId}
        meId={meId}
        members={members}
        roles={roles}
        invites={invites}
        teamName={teamName}
        isDono={isDono}
        canCtx={canCtx}
        isLight={isLight}
        onReload={() => void load()}
        onTeamNameSaved={setTeamName}
        onMemberRoleChanged={() => void load()}
        onOpenMember={(id) => setPerfilAberto(id)}
      />

      <MembroPerfilPanel
        open={!!perfilAberto}
        onClose={() => setPerfilAberto(null)}
        membro={perfilAberto ? perfis[perfilAberto] || null : null}
        supabase={supabase}
        officeId={officeId}
        meId={meId}
        isDono={isDono}
        roles={roles}
        isLight={isLight}
        officeName={officeNome}
        onChanged={() => void load()}
        podeApresentar={
          !!perfilAberto &&
          (perfilAberto === meId || isDono || !!canCtx?.isSystemCeo)
        }
        podeVerContatoSensivel={
          !!perfilAberto && (perfilAberto === meId || isDono)
        }
      />
    </PageContainer>
  )
}
