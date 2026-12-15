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
import { EntrarEmEquipePanel } from '@/components/equipe/EntrarEmEquipePanel'
import { CadastroIncompletoCard } from '@/components/cadastro/CadastroIncompletoCard'
import { useCadastroIncompleto } from '@/components/cadastro/CadastroIncompletoProvider'
import { useOfficeScopeOptional } from '@/components/office/OfficeProvider'
import { Briefcase } from 'lucide-react'
import { PageContainer } from '@/components/layout/PageContainer'
import { ContentAreaLoading } from '@/components/layout/ContentAreaLoading'
import { PageTitle } from '@/components/ui/PageTitle'
import { type Office } from '@/lib/escritorio'
import { nomeExibicao } from '@/lib/nome-exibicao'
import { type CanContext, type OfficeRoleRow } from '@/lib/permissions/can'
import {
  carregarPermissoesUsuario,
  ensureDefaultRoles,
  listarCargosEscritorio,
} from '@/lib/permissions/office-roles'
import { criarEscritorioParaDono } from '@/lib/criar-escritorio'
import {
  ROTULO_SOCIO_FUNDADOR,
  parecePapelSocioFundador,
  rotuloPapel,
} from '@/lib/papeis/rotulos'
import type { Database } from '@/lib/supabase/database.types'

const supabase = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

export default function EquipePage() {
  const {
    progresso: progressoCadastro,
    atuarSemEscritorio,
    podeAtuarSemEscritorio,
    refresh: refreshCadastro,
  } = useCadastroIncompleto()
  const officeScope = useOfficeScopeOptional()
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

    const { data: me } = await supabase.from('lawyers').select('*').eq('id', user.id).maybeSingle()
    if (!me) {
      setLoading(false)
      return
    }

    let oid = me.office_id as string | null
    setIsDono(false)

    // Preferir membership existente (convite) antes de criar escritório individual
    const { data: memsMe } = await supabase
      .from('office_members')
      .select('office_id')
      .eq('lawyer_id', user.id)
      .order('created_at', { ascending: true })
    const memOfficeIds = (memsMe || []).map((m) => m.office_id as string).filter(Boolean)

    // Se há vários offices, preferir o que NÃO é individual (owner ≠ eu)
    let preferredTeamId: string | null = null
    if (memOfficeIds.length > 0) {
      const { data: offs } = await supabase
        .from('offices')
        .select('id, owner_id')
        .in('id', memOfficeIds)
      preferredTeamId =
        (offs || []).find((o) => o.owner_id !== user.id)?.id ||
        memOfficeIds[0] ||
        null
    }

    if (oid && !memOfficeIds.includes(oid)) {
      oid = preferredTeamId
    }
    if (!oid) oid = preferredTeamId
    // office_id aponta para individual mas há escritório de equipe
    if (oid && preferredTeamId && oid !== preferredTeamId) {
      const { data: curOff } = await supabase
        .from('offices')
        .select('owner_id')
        .eq('id', oid)
        .maybeSingle()
      if (curOff?.owner_id === user.id) oid = preferredTeamId
    }

    let precisaCriarOffice = !oid || oid === me.id
    if (oid && oid !== me.id) {
      const { data: officeExiste } = await supabase
        .from('offices')
        .select('id')
        .eq('id', oid)
        .maybeSingle()
      if (!officeExiste) precisaCriarOffice = true
    }
    // Já tem vínculo de equipe → nunca cria escritório solo por cima
    if (memOfficeIds.length > 0 && oid && memOfficeIds.includes(oid)) {
      precisaCriarOffice = false
    }

    if (precisaCriarOffice) {
      const { officeId: created } = await criarEscritorioParaDono(supabase, me)
      oid = created
      if (created) setIsDono(true)
    } else if (oid && oid !== me.office_id) {
      await supabase
        .from('lawyers')
        .update({ office_id: oid, office_role: me.office_role || 'member' })
        .eq('id', user.id)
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
            'code, email, role_id, invite_type, status, expires_at, created_at, used',
          )
          .eq('office_id', oid)
          .order('created_at', { ascending: false }),
      ])

    setRoles(rolesList)
    setInvites((inviteRows || []) as unknown as InviteRow[])

    if (office) {
      setOfficeNome((office as Office).nome || '')
      setTeamName((office as Office).team_name || 'Equipe')
      const isOwner = (office as { owner_id?: string | null }).owner_id === user.id
      setIsDono(isOwner)
    }

    // Owner = offices.owner_id (fonte da verdade) — único CEO / Dono.
    const ownerId = (office as { owner_id?: string | null } | null)?.owner_id || null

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

      const [{ data: lawyers }, { data: oabs }] = await Promise.all([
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
      ])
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
        const isDonoMem = !!ownerId && m.lawyer_id === ownerId
        // Nome real: lawyers.name; se vazio, e-mail (via nomeExibicao).
        const display = nomeExibicao({
          display_name: m.display_name,
          name: l?.name,
          email: l?.email,
          office_name: office?.nome || l?.office_name,
          full_name: m.lawyer_id === user.id ? meuFullName : null,
        })
        let roleNome: string
        if (isDonoMem) {
          roleNome = ROTULO_SOCIO_FUNDADOR
        } else if (role?.nome && !parecePapelSocioFundador(role.nome)) {
          roleNome = rotuloPapel(role.nome)
        } else if (m.role === 'gestor') {
          roleNome = 'Gestor'
        } else {
          roleNome = 'Advogado'
        }
        memberList.push({
          lawyer_id: m.lawyer_id,
          role: isDonoMem ? 'dono' : 'advogado',
          role_id: m.role_id || null,
          role_nome: roleNome,
          role_cor: isDonoMem ? '#D9A21B' : role?.cor || null,
          role_nivel: isDonoMem ? Number.MAX_SAFE_INTEGER : role?.nivel ?? 0,
          selfie_url: l?.selfie_url || null,
          name: display || l?.email || '—',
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
          role_cor: isDonoMem ? '#D9A21B' : role?.cor || null,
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

  useEffect(() => {
    if (loading) return
    const main = document.querySelector('.marple-dashboard-main')
    if (main instanceof HTMLElement) main.scrollTop = 0
    window.scrollTo(0, 0)
  }, [loading])

  if (loading) {
    return <ContentAreaLoading label="Carregando equipe" />
  }

  if (!officeId || !meId) {
    const progresso =
      progressoCadastro || {
        percent: 0,
        completo: false,
        pendentes: [
          {
            id: 'nome_escritorio',
            label: 'Nome do escritório/sociedade',
            href: '/institucional?tab=escritorio&campo=nome',
          },
        ],
      }
    return (
      <PageContainer title={<PageTitle icon={Briefcase} lead="Minha" accent="Equipe" />}>
        <div className="flex flex-col items-center gap-8 px-4 py-10">
          <CadastroIncompletoCard
            progresso={progresso}
            nomeArea="Minha Equipe"
            isLight={isLight}
            onAtuarSemEscritorio={
              podeAtuarSemEscritorio
                ? async () => {
                    const ok = await atuarSemEscritorio()
                    if (ok) {
                      await officeScope?.refreshOffices()
                      await refreshCadastro()
                      await load()
                    }
                  }
                : undefined
            }
          />
          <div className="w-full max-w-lg">
            <EntrarEmEquipePanel
              isLight={isLight}
              title="Já tenho convite"
              onAccepted={() => void load()}
            />
          </div>
        </div>
      </PageContainer>
    )
  }

  return (
    <PageContainer
      title={<PageTitle icon={Briefcase} lead="Minha" accent="Equipe" />}
      subtitle="Membros, convites e permissões do escritório."
    >
      <div className="mb-4">
        <EntrarEmEquipePanel
          isLight={isLight}
          title="Entrar em uma equipe"
          onAccepted={() => void load()}
        />
      </div>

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
