/**
 * Helpers do grupo matriz + filiais (área /escritorio).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Office, OfficeMemberRole } from '@/lib/escritorio'
import { isGestaoRole, legacyToOfficeRole } from '@/lib/escritorio'
import { ROTULO_SOCIO_FUNDADOR } from '@/lib/papeis/rotulos'
import { obterPlanoEfetivo, type PlanoEfetivo } from '@/lib/planos/limites'

export type UnidadeResumo = Office & {
  is_matriz: boolean
  membros_count: number
  clientes_count: number
  peticoes_mes: number
  tarefas_abertas: number
  gestor_nome: string | null
  gestor_id: string | null
  role_meu?: OfficeMemberRole | null
}

export type GrupoEscritorio = {
  matriz: Office
  filiais: Office[]
  unidades: Office[]
  plano: PlanoEfetivo
  podeGerenciarGrupo: boolean
  podeCriarFilial: boolean
}

/** Raiz do grupo (matriz). */
export function officeIdRaizDe(office: Pick<Office, 'id' | 'parent_office_id'>): string {
  return office.parent_office_id || office.id
}

export async function carregarMatrizEFiliais(
  supabase: SupabaseClient,
  officeId: string,
): Promise<{ matriz: Office | null; filiais: Office[] }> {
  const { data: office } = await supabase
    .from('offices')
    .select('*')
    .eq('id', officeId)
    .maybeSingle()

  if (!office) return { matriz: null, filiais: [] }

  const matrizId = (office.parent_office_id as string) || (office.id as string)
  const { data: matriz } =
    matrizId === office.id
      ? { data: office as Office }
      : await supabase.from('offices').select('*').eq('id', matrizId).maybeSingle()

  const { data: filiais } = await supabase
    .from('offices')
    .select('*')
    .eq('parent_office_id', matrizId)
    .order('nome', { ascending: true })

  return {
    matriz: (matriz as Office) || null,
    filiais: ((filiais as Office[]) || []),
  }
}

export async function usuarioPodeGerenciarGrupo(
  supabase: SupabaseClient,
  userId: string,
  matrizId: string,
): Promise<boolean> {
  const { data: me } = await supabase
    .from('lawyers')
    .select('is_super_admin')
    .eq('id', userId)
    .maybeSingle()
  if (me?.is_super_admin) return true

  const { data: matriz } = await supabase
    .from('offices')
    .select('owner_id')
    .eq('id', matrizId)
    .maybeSingle()
  if (matriz?.owner_id === userId) return true

  const { data: mem } = await supabase
    .from('office_members')
    .select('role')
    .eq('office_id', matrizId)
    .eq('lawyer_id', userId)
    .maybeSingle()

  return mem?.role === 'dono'
}

export async function usuarioPodeGerenciarUnidade(
  supabase: SupabaseClient,
  userId: string,
  officeId: string,
): Promise<boolean> {
  const { data: office } = await supabase
    .from('offices')
    .select('id, parent_office_id, owner_id')
    .eq('id', officeId)
    .maybeSingle()
  if (!office) return false

  const matrizId = (office.parent_office_id as string) || (office.id as string)
  if (await usuarioPodeGerenciarGrupo(supabase, userId, matrizId)) return true

  const { data: mem } = await supabase
    .from('office_members')
    .select('role')
    .eq('office_id', officeId)
    .eq('lawyer_id', userId)
    .maybeSingle()

  return isGestaoRole(mem?.role as string)
}

export async function periodoUtcAtual(): Promise<string> {
  const d = new Date()
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  return `${y}-${m}`
}

export async function contarMetricasUnidade(
  supabase: SupabaseClient,
  officeId: string,
  periodo?: string,
): Promise<{
  membros: number
  clientes: number
  peticoesMes: number
  tarefasAbertas: number
}> {
  const mes = periodo || (await periodoUtcAtual())

  const [
    { count: membros },
    { count: clientes },
    { count: peticoes },
    { count: tarefas },
  ] = await Promise.all([
    supabase
      .from('office_members')
      .select('lawyer_id', { count: 'exact', head: true })
      .eq('office_id', officeId),
    supabase
      .from('clients')
      .select('id', { count: 'exact', head: true })
      .eq('office_id', officeId)
      .neq('status', 'archived'),
    supabase
      .from('documents')
      .select('id', { count: 'exact', head: true })
      .eq('office_id', officeId)
      .gte('created_at', `${mes}-01T00:00:00.000Z`),
    supabase
      .from('tasks')
      .select('id', { count: 'exact', head: true })
      .eq('office_id', officeId)
      .neq('status', 'concluida'),
  ])

  return {
    membros: membros ?? 0,
    clientes: clientes ?? 0,
    peticoesMes: peticoes ?? 0,
    tarefasAbertas: tarefas ?? 0,
  }
}

export async function resolverGestorUnidade(
  supabase: SupabaseClient,
  officeId: string,
): Promise<{ id: string | null; nome: string | null }> {
  const { data: gestors } = await supabase
    .from('office_members')
    .select('lawyer_id, role')
    .eq('office_id', officeId)
    .in('role', ['gestor', 'dono'])
    .order('role', { ascending: true })

  const first = (gestors || []).find((g) => g.role === 'gestor') || (gestors || [])[0]
  if (!first?.lawyer_id) return { id: null, nome: null }

  const { data: lawyer } = await supabase
    .from('lawyers')
    .select('id, name')
    .eq('id', first.lawyer_id)
    .maybeSingle()

  return {
    id: (lawyer?.id as string) || (first.lawyer_id as string),
    nome: (lawyer?.name as string) || null,
  }
}

export async function montarResumoUnidade(
  supabase: SupabaseClient,
  office: Office,
  meuRole?: OfficeMemberRole | null,
): Promise<UnidadeResumo> {
  const [metrics, gestor] = await Promise.all([
    contarMetricasUnidade(supabase, office.id),
    resolverGestorUnidade(supabase, office.id),
  ])
  return {
    ...office,
    is_matriz: !office.parent_office_id,
    membros_count: metrics.membros,
    clientes_count: metrics.clientes,
    peticoes_mes: metrics.peticoesMes,
    tarefas_abertas: metrics.tarefasAbertas,
    gestor_nome: gestor.nome,
    gestor_id: gestor.id,
    role_meu: meuRole ?? null,
  }
}

export async function carregarGrupoDoUsuario(
  supabase: SupabaseClient,
  userId: string,
  preferredOfficeId?: string | null,
): Promise<GrupoEscritorio | null> {
  const { data: me } = await supabase
    .from('lawyers')
    .select('office_id, is_super_admin')
    .eq('id', userId)
    .maybeSingle()

  const seedId = preferredOfficeId || (me?.office_id as string | null)
  if (!seedId) {
    const { data: mem } = await supabase
      .from('office_members')
      .select('office_id')
      .eq('lawyer_id', userId)
      .limit(1)
      .maybeSingle()
    if (!mem?.office_id) return null
    return carregarGrupoDoUsuario(supabase, userId, mem.office_id as string)
  }

  const { matriz, filiais } = await carregarMatrizEFiliais(supabase, seedId)
  if (!matriz) return null

  const plano = await obterPlanoEfetivo(matriz.id, supabase)
  const podeGerenciarGrupo = await usuarioPodeGerenciarGrupo(supabase, userId, matriz.id)

  return {
    matriz,
    filiais,
    unidades: [matriz, ...filiais],
    plano,
    podeGerenciarGrupo,
    podeCriarFilial: podeGerenciarGrupo,
  }
}

export function roleMembershipLabel(role: string | null | undefined): string {
  const r = legacyToOfficeRole(role)
  if (r === 'dono') return ROTULO_SOCIO_FUNDADOR
  if (r === 'gestor') return 'Gestor'
  return 'Membro'
}
