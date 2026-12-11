import type { SupabaseClient } from '@supabase/supabase-js'
import { nomeExibicao } from '@/lib/nome-exibicao'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Db = SupabaseClient<any, any, any>

export interface MembroEquipe {
  id: string
  name: string | null
  office_role?: string | null
  role_id?: string | null
  role_nome?: string | null
  role_cor?: string | null
  display_name?: string | null
}

export const ROTULO_SEM_RESPONSAVEL = 'Sem responsável'

/**
 * Membros do(s) escritório(s) do escopo atual.
 * Usa display_name do membership (nunca o nome do escritório como fallback).
 */
export async function carregarMembrosEscritorio(
  db: Db,
  userId: string,
  officeIds?: string[] | null,
): Promise<MembroEquipe[]> {
  const { data: eu } = await db
    .from('lawyers')
    .select('id, name, email, office_id, office_role, office_name')
    .eq('id', userId)
    .maybeSingle()
  if (!eu) return []

  const ids =
    officeIds && officeIds.length > 0
      ? officeIds
      : eu.office_id
        ? [eu.office_id as string]
        : []

  if (ids.length === 0) {
    return [
      {
        id: eu.id,
        name: nomeExibicao({
          name: eu.name,
          email: eu.email,
          office_name: eu.office_name,
        }),
        office_role: eu.office_role,
      },
    ]
  }

  const [{ data: fromMembers }, { data: offices }] = await Promise.all([
    db
      .from('office_members')
      .select('lawyer_id, role, role_id, display_name, office_id')
      .in('office_id', ids),
    db.from('offices').select('id, nome, owner_id').in('id', ids),
  ])

  const officeNomeById = new Map((offices || []).map((o) => [o.id as string, o.nome as string]))
  const ownerIds = new Set(
    (offices || []).map((o) => o.owner_id as string | null).filter(Boolean) as string[]
  )
  const memByLawyer = new Map(
    (fromMembers || []).map((m) => [m.lawyer_id as string, m]),
  )
  const lawyerIds = Array.from(new Set((fromMembers || []).map((m) => m.lawyer_id as string)))

  const roleIds = Array.from(
    new Set((fromMembers || []).map((m) => m.role_id as string | null).filter(Boolean)),
  ) as string[]

  const rolesById = new Map<string, { nome: string; cor: string }>()
  if (roleIds.length > 0) {
    const { data: roles } = await db
      .from('office_roles')
      .select('id, nome, cor')
      .in('id', roleIds)
    for (const r of roles || []) {
      rolesById.set(r.id as string, { nome: r.nome as string, cor: r.cor as string })
    }
  }

  let lawyers: {
    id: string
    name: string | null
    email: string | null
    office_role: string | null
    office_id: string | null
    office_name: string | null
  }[] = []

  if (lawyerIds.length > 0) {
    const { data: time } = await db
      .from('lawyers')
      .select('id, name, email, office_role, office_id, office_name')
      .in('id', lawyerIds)
      .order('name')
    lawyers = time || []
  } else {
    const { data: time } = await db
      .from('lawyers')
      .select('id, name, email, office_role, office_id, office_name')
      .in('office_id', ids)
      .order('name')
    lawyers = time || []
  }

  const profileNomeById = new Map<string, string>()
  const idsParaPerfil = lawyers.map((l) => l.id)
  if (idsParaPerfil.length > 0) {
    const { data: profiles, error: profilesErr } = await db
      .from('profiles')
      .select('id, nome')
      .in('id', idsParaPerfil)
    if (!profilesErr) {
      for (const p of profiles || []) {
        if (p?.id && p?.nome) profileNomeById.set(p.id as string, String(p.nome))
      }
    }
  }

  const membros: MembroEquipe[] = lawyers.map((l) => {
    const mem = memByLawyer.get(l.id)
    const role = mem?.role_id ? rolesById.get(mem.role_id as string) : undefined
    const membershipRole = (mem?.role as string) || null
    const officeName =
      (mem?.office_id && officeNomeById.get(mem.office_id as string)) ||
      l.office_name ||
      null
    // Cargo: só offices.owner_id é CEO/Dono; demais usam cargo real.
    const isDonoMem = ownerIds.has(l.id)
    const roleNome = isDonoMem
      ? 'CEO / Dono'
      : role?.nome &&
          role.nome.toLowerCase() !== 'ceo / dono' &&
          role.nome.toLowerCase() !== 'dono'
        ? role.nome
        : membershipRole === 'gestor'
          ? 'Gestor'
          : membershipRole === 'secretaria'
            ? 'Secretária'
            : membershipRole === 'estagiario'
              ? 'Estagiário'
              : membershipRole === 'socio'
                ? 'Sócio'
                : 'Advogado'
    return {
      id: l.id,
      name: nomeExibicao({
        display_name: (mem?.display_name as string) || null,
        name: l.name,
        email: l.email,
        office_name: officeName,
        profile_nome: profileNomeById.get(l.id) || null,
      }),
      office_role: membershipRole || l.office_role,
      role_id: (mem?.role_id as string) || null,
      role_nome: roleNome,
      role_cor: role?.cor || null,
      display_name: (mem?.display_name as string) || null,
    }
  })

  if (!membros.some((m) => m.id === eu.id)) {
    membros.unshift({
      id: eu.id,
      name: nomeExibicao({
        name: eu.name,
        email: eu.email,
        office_name: eu.office_name,
      }),
      office_role: eu.office_role,
    })
  }
  return membros
}

export async function carregarNomesForaDaEquipe(
  db: Db,
  ids: string[],
): Promise<Record<string, string>> {
  const unicos = Array.from(new Set(ids.filter(Boolean)))
  if (unicos.length === 0) return {}
  const { data } = await db.from('lawyers').select('id, name, email, office_name').in('id', unicos)
  const mapa: Record<string, string> = {}
  for (const l of data || []) {
    mapa[l.id] = nomeExibicao({
      name: l.name,
      email: l.email,
      office_name: l.office_name,
    })
  }
  return mapa
}

export function rotuloResponsavel(
  lawyerId: string | null | undefined,
  membros: MembroEquipe[],
  nomesExtras: Record<string, string> = {},
): { texto: string; foraDaEquipe: boolean; atribuido: boolean } {
  if (!lawyerId) return { texto: ROTULO_SEM_RESPONSAVEL, foraDaEquipe: false, atribuido: false }

  const membro = membros.find((m) => m.id === lawyerId)
  if (membro) {
    return { texto: membro.name?.trim() || 'Membro sem nome', foraDaEquipe: false, atribuido: true }
  }

  const nome = nomesExtras[lawyerId]
  return {
    texto: nome ? `${nome} (fora da equipe)` : 'Responsável fora da equipe',
    foraDaEquipe: true,
    atribuido: true,
  }
}
