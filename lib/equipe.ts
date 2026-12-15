import type { SupabaseClient } from '@supabase/supabase-js'
import { nomeExibicao } from '@/lib/nome-exibicao'
import {
  ROTULO_SOCIO_FUNDADOR,
  parecePapelSocioFundador,
  rotuloPapel,
} from '@/lib/papeis/rotulos'
import { resolverCorCargo } from '@/lib/role-color'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Db = SupabaseClient<any, any, any>

export interface MembroEquipe {
  id: string
  name: string | null
  email?: string | null
  office_role?: string | null
  role_id?: string | null
  role_nome?: string | null
  role_cor?: string | null
  /** true se lawyer_id === offices.owner_id do escritório do escopo. */
  is_owner?: boolean
  display_name?: string | null
  /** Foto: lawyers.selfie_url (não existe lawyers.avatar / logo como cargo). */
  selfie_url?: string | null
}

export const ROTULO_SEM_RESPONSAVEL = 'Sem responsável'

const LAWYER_TEAM_SELECT = 'id, name, email, office_role, office_id, office_name, selfie_url'

/**
 * Inclui o escritório atual + filiais (parent_office_id ∈ officeIds).
 */
export async function officeIdsComFiliais(
  db: Db,
  officeIds: string[] | null | undefined,
): Promise<string[]> {
  const base = Array.from(new Set((officeIds || []).filter(Boolean)))
  if (base.length === 0) return []
  const { data: children } = await db
    .from('offices')
    .select('id')
    .in('parent_office_id', base)
  const childIds = (children || []).map((c) => c.id as string)
  return Array.from(new Set([...base, ...childIds]))
}

const EQUIPE_CACHE_TTL_MS = 5 * 60 * 1000

/** Resultado da regra “faz parte de equipe” (esconde opção autônomo). */
export type FazParteDeEquipeInfo = {
  fazParte: boolean
  officeId: string | null
  officeNome: string | null
}

type CacheEntry<T> = { at: number; value: T }
const membrosCache = new Map<string, CacheEntry<MembroEquipe[]>>()
const fazParteCache = new Map<string, CacheEntry<FazParteDeEquipeInfo>>()

function cacheKeyMembros(userId: string, officeIds: string[]): string {
  return `${userId}:${officeIds.slice().sort().join(',')}`
}

/** Invalida caches de equipe (após convite, editar membros, trocar escritório). */
export function invalidateEquipeCache(userId?: string) {
  if (!userId) {
    membrosCache.clear()
    fazParteCache.clear()
    return
  }
  for (const key of Array.from(membrosCache.keys())) {
    if (key.startsWith(`${userId}:`)) membrosCache.delete(key)
  }
  fazParteCache.delete(userId)
}

/**
 * Membros do(s) escritório(s) do escopo atual (e sub-escritórios se incluídos nos IDs).
 * Fonte: office_members → lawyers (name, email, selfie_url) + office_roles (cargo).
 * Não usa lawyers.cargo / lawyers.nome / lawyers.avatar.
 * Cache em memória 5 min (invalidateEquipeCache para forçar).
 */
export async function carregarMembrosEscritorio(
  db: Db,
  userId: string,
  officeIds?: string[] | null,
): Promise<MembroEquipe[]> {
  const idsHint = Array.from(new Set((officeIds || []).filter(Boolean))).sort()
  const hintKey = cacheKeyMembros(userId, idsHint)
  const hit = membrosCache.get(hintKey)
  if (hit && Date.now() - hit.at < EQUIPE_CACHE_TTL_MS) {
    return hit.value
  }

  const result = await carregarMembrosEscritorioUncached(db, userId, officeIds)
  const resolvedIds =
    idsHint.length > 0
      ? idsHint
      : result[0]
        ? [] /* solo sem office — chave hint */
        : idsHint
  // Guarda sob a chave pedida (consumidores tipicamente passam officeIds do scope)
  membrosCache.set(hintKey, { at: Date.now(), value: result })
  if (resolvedIds.length && resolvedIds.join(',') !== idsHint.join(',')) {
    membrosCache.set(cacheKeyMembros(userId, resolvedIds), {
      at: Date.now(),
      value: result,
    })
  }
  return result
}

async function carregarMembrosEscritorioUncached(
  db: Db,
  userId: string,
  officeIds?: string[] | null,
): Promise<MembroEquipe[]> {
  const { data: eu } = await db
    .from('lawyers')
    .select(LAWYER_TEAM_SELECT)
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
        email: eu.email,
        office_role: eu.office_role,
        selfie_url: (eu.selfie_url as string) || null,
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

  type LawyerTeamRow = {
    id: string
    name: string | null
    email: string | null
    office_role: string | null
    office_id: string | null
    office_name: string | null
    selfie_url: string | null
  }
  const lawyersById = new Map<string, LawyerTeamRow>()

  if (lawyerIds.length > 0) {
    const { data: time } = await db
      .from('lawyers')
      .select(LAWYER_TEAM_SELECT)
      .in('id', lawyerIds)
      .order('name')
    for (const l of (time || []) as LawyerTeamRow[]) {
      lawyersById.set(l.id, l)
    }
  } else {
    const { data: time } = await db
      .from('lawyers')
      .select(LAWYER_TEAM_SELECT)
      .in('office_id', ids)
      .order('name')
    for (const l of (time || []) as LawyerTeamRow[]) {
      lawyersById.set(l.id, l)
      if (!memByLawyer.has(l.id)) {
        memByLawyer.set(l.id, {
          lawyer_id: l.id,
          role: l.office_role,
          role_id: null,
          display_name: null,
          office_id: l.office_id,
        })
      }
    }
  }

  // Itera memberships (fonte da verdade); lawyers só enriquecem nome/foto.
  const idsParaListar =
    lawyerIds.length > 0 ? lawyerIds : Array.from(lawyersById.keys())

  const membros: MembroEquipe[] = idsParaListar.map((lid) => {
    const l = lawyersById.get(lid)
    const mem = memByLawyer.get(lid)
    const role = mem?.role_id ? rolesById.get(mem.role_id as string) : undefined
    const membershipRole = (mem?.role as string) || null
    const officeName =
      (mem?.office_id && officeNomeById.get(mem.office_id as string)) ||
      l?.office_name ||
      null
    // Cargo: só offices.owner_id é sócio fundador; demais usam office_roles.nome.
    const isDonoMem = ownerIds.has(lid)
    const roleNome = isDonoMem
      ? ROTULO_SOCIO_FUNDADOR
      : role?.nome && !parecePapelSocioFundador(role.nome)
        ? rotuloPapel(role.nome)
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
      id: lid,
      name: nomeExibicao({
        display_name: (mem?.display_name as string) || null,
        name: l?.name || null,
        email: l?.email || null,
        office_name: officeName,
      }),
      email: l?.email || null,
      office_role: membershipRole || l?.office_role || null,
      role_id: (mem?.role_id as string) || null,
      role_nome: roleNome,
      role_cor: resolverCorCargo({
        isOwner: isDonoMem,
        roleCor: role?.cor || null,
      }),
      is_owner: isDonoMem,
      display_name: (mem?.display_name as string) || null,
      selfie_url: l?.selfie_url || null,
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
      email: eu.email,
      office_role: eu.office_role,
      selfie_url: (eu.selfie_url as string) || null,
    })
  }

  // Bucket selfies é privado: assina paths para <img src>
  try {
    const { resolverSelfieUrlParaExibicao } = await import('@/lib/selfie/upload')
    await Promise.all(
      membros.map(async (m) => {
        if (!m.selfie_url) return
        const signed = await resolverSelfieUrlParaExibicao(db, m.selfie_url)
        if (signed) m.selfie_url = signed
      }),
    )
  } catch {
    /* soft-fail: avatar fica sem foto */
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

/**
 * Escritório “de equipe” se o usuário não é o owner (entrou por convite)
 * ou se há outros membros além dele.
 */
export function isEscritorioDeEquipe(opts: {
  lawyerId: string
  ownerId: string | null | undefined
  memberCount: number
}): boolean {
  if (opts.ownerId && opts.ownerId !== opts.lawyerId) return true
  if (opts.memberCount > 1) return true
  return false
}

export function textoFazParteDoEscritorio(nome: string | null | undefined): string {
  const n = String(nome || '').trim()
  return n ? `Você faz parte do escritório ${n}` : 'Você faz parte de um escritório'
}

/**
 * Faz parte de equipe se tiver ≥1 vínculo em office_members com escritório
 * que NÃO é só dele (outros membros, ou não é owner / entrou por convite).
 * Sem vínculo ou sozinho no próprio escritório individual → não faz parte
 * (opção “Advogado autônomo” continua disponível).
 * Cache 5 min — chame invalidateEquipeCache após mudanças de membership.
 */
export async function avaliarFazParteDeEquipe(
  db: Db,
  lawyerId: string,
): Promise<FazParteDeEquipeInfo> {
  const vazio: FazParteDeEquipeInfo = {
    fazParte: false,
    officeId: null,
    officeNome: null,
  }
  if (!lawyerId) return vazio

  const cached = fazParteCache.get(lawyerId)
  if (cached && Date.now() - cached.at < EQUIPE_CACHE_TTL_MS) {
    return cached.value
  }

  const { data: mems } = await db
    .from('office_members')
    .select('office_id')
    .eq('lawyer_id', lawyerId)

  const officeIds = Array.from(
    new Set((mems || []).map((m) => m.office_id as string).filter(Boolean)),
  )
  if (officeIds.length === 0) {
    fazParteCache.set(lawyerId, { at: Date.now(), value: vazio })
    return vazio
  }

  const [{ data: offices }, { data: allMems }] = await Promise.all([
    db.from('offices').select('id, nome, owner_id').in('id', officeIds),
    db.from('office_members').select('office_id, lawyer_id').in('office_id', officeIds),
  ])

  const countByOffice = new Map<string, number>()
  for (const m of allMems || []) {
    const oid = m.office_id as string
    countByOffice.set(oid, (countByOffice.get(oid) || 0) + 1)
  }

  for (const of of offices || []) {
    const oid = of.id as string
    const count = countByOffice.get(oid) || 0
    if (
      isEscritorioDeEquipe({
        lawyerId,
        ownerId: (of.owner_id as string | null) || null,
        memberCount: count,
      })
    ) {
      const value = {
        fazParte: true,
        officeId: oid,
        officeNome: String(of.nome || '').trim() || null,
      }
      fazParteCache.set(lawyerId, { at: Date.now(), value })
      return value
    }
  }

  // Só vínculos solo no próprio escritório — usa o primeiro para nome se útil.
  const primeiro = (offices || [])[0]
  const value = {
    fazParte: false,
    officeId: (primeiro?.id as string) || officeIds[0] || null,
    officeNome: String(primeiro?.nome || '').trim() || null,
  }
  fazParteCache.set(lawyerId, { at: Date.now(), value })
  return value
}

/**
 * Alias estável para UIs (onboarding / institucional).
 * Mesma regra de `avaliarFazParteDeEquipe`.
 */
export type SituacaoEquipe = {
  fazParteDeEquipe: boolean
  nomeEscritorio: string | null
  officeId: string | null
}

export async function avaliarSituacaoEquipe(
  db: Db,
  userId: string,
): Promise<SituacaoEquipe> {
  const info = await avaliarFazParteDeEquipe(db, userId)
  return {
    fazParteDeEquipe: info.fazParte,
    nomeEscritorio: info.officeNome,
    officeId: info.officeId,
  }
}
