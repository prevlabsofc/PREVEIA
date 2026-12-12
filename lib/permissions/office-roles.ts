import type { SupabaseClient } from '@supabase/supabase-js'
import {
  ALL_PERMISSIONS_TRUE,
  can,
  effectivePermissions,
  normalizeRoleRow,
  parsePermissions,
  type CanContext,
  type OfficeRolePermissions,
  type OfficeRoleRow,
  type PermissaoKey,
  type PermissionOverrides,
} from '@/lib/permissions/can'
import { isGestaoRole } from '@/lib/escritorio'

export type {
  CanContext,
  OfficeRolePermissions,
  OfficeRoleRow,
  PermissaoKey,
  PermissionOverrides,
}
export { can, effectivePermissions, parsePermissions, normalizeRoleRow, ALL_PERMISSIONS_TRUE }

export type PermissoesUsuario = {
  officeId: string | null
  isDono: boolean
  /** true só se offices.owner_id === userId (ignora super admin). */
  isOwner: boolean
  roleId: string | null
  role: OfficeRoleRow | null
  rolePermissions: OfficeRolePermissions
  overrides: PermissionOverrides
  permissions: OfficeRolePermissions
  context: CanContext
}

const VAZIO: PermissoesUsuario = {
  officeId: null,
  isDono: false,
  isOwner: false,
  roleId: null,
  role: null,
  rolePermissions: {},
  overrides: {},
  permissions: {},
  context: { isDono: false, rolePermissions: {}, overrides: {}, permissions: {} },
}

/**
 * Resolve o escritório efetivo do usuário.
 * Preferência: officeIdOverride (seletor) → lawyers.office_id → membership em office_members.
 */
async function resolverOfficeId(
  supabase: SupabaseClient,
  userId: string,
  profileOfficeId: string | null | undefined,
  officeIdOverride?: string | null,
): Promise<string | null> {
  const override = officeIdOverride?.trim() || null
  if (override) {
    const { data: mem } = await supabase
      .from('office_members')
      .select('office_id')
      .eq('lawyer_id', userId)
      .eq('office_id', override)
      .maybeSingle()
    if (mem?.office_id) return override

    if (profileOfficeId === override) return override

    const { data: office } = await supabase
      .from('offices')
      .select('id, parent_office_id')
      .eq('id', override)
      .maybeSingle()
    if (office?.parent_office_id) {
      const { data: parentMem } = await supabase
        .from('office_members')
        .select('role')
        .eq('office_id', office.parent_office_id)
        .eq('lawyer_id', userId)
        .maybeSingle()
      if (parentMem && isGestaoRole(parentMem.role as string)) return override
    }
  }

  if (profileOfficeId) return profileOfficeId

  const { data: firstMem } = await supabase
    .from('office_members')
    .select('office_id')
    .eq('lawyer_id', userId)
    .limit(1)
    .maybeSingle()

  return (firstMem?.office_id as string) || null
}

/** Carrega cargo + overrides + permissões efetivas do usuário. */
export async function carregarPermissoesUsuario(
  supabase: SupabaseClient,
  userId: string,
  officeIdOverride?: string | null,
): Promise<PermissoesUsuario> {
  const { data: me } = await supabase
    .from('lawyers')
    .select('id, office_id, office_role, is_super_admin')
    .eq('id', userId)
    .maybeSingle()

  const officeId = await resolverOfficeId(
    supabase,
    userId,
    (me?.office_id as string) || null,
    officeIdOverride,
  )

  if (!officeId) return VAZIO

  const isSuperAdmin = me?.is_super_admin === true

  const [{ data: mem }, { data: office }] = await Promise.all([
    supabase
      .from('office_members')
      .select('role, role_id, display_name')
      .eq('office_id', officeId)
      .eq('lawyer_id', userId)
      .maybeSingle(),
    supabase.from('offices').select('owner_id').eq('id', officeId).maybeSingle(),
  ])

  // Dono/CEO = apenas offices.owner_id (fonte única). Super admin da plataforma mantém acesso total.
  // Cor do avatar usa isOwner (não super admin).
  const isOwnerByOffice = office?.owner_id === userId
  const isDono = isOwnerByOffice || isSuperAdmin

  let role: OfficeRoleRow | null = null
  if (mem?.role_id) {
    const { data: roleRow } = await supabase
      .from('office_roles')
      .select('*')
      .eq('id', mem.role_id)
      .maybeSingle()
    if (roleRow) role = normalizeRoleRow(roleRow as Record<string, unknown>)
  }

  // Fallback: se é dono do office mas sem role_id, tenta achar cargo CEO/Dono.
  // Evita `.or(...ilike.%CEO%...)` — o `%` na query string gera 400 no PostgREST.
  if (!role && isOwnerByOffice) {
    const { data: systemRole } = await supabase
      .from('office_roles')
      .select('id, nome, cor, nivel, permissoes, is_system, office_id')
      .eq('office_id', officeId)
      .eq('is_system', true)
      .order('nivel', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (systemRole) {
      role = normalizeRoleRow(systemRole as Record<string, unknown>)
    } else {
      const { data: namedRoles } = await supabase
        .from('office_roles')
        .select('id, nome, cor, nivel, permissoes, is_system, office_id')
        .eq('office_id', officeId)
        .order('nivel', { ascending: false })
        .limit(20)
      const ceoRole = (namedRoles || []).find((r) =>
        /ceo|dono/i.test(String((r as { nome?: string }).nome || '')),
      )
      if (ceoRole) role = normalizeRoleRow(ceoRole as Record<string, unknown>)
    }
  }

  const rolePermissions = isDono
    ? { ...ALL_PERMISSIONS_TRUE }
    : role?.permissoes || {}

  const overrides: PermissionOverrides = {}
  const { data: overrideRows } = await supabase
    .from('member_permission_overrides')
    .select('permissao, valor')
    .eq('office_id', officeId)
    .eq('user_id', userId)

  for (const row of overrideRows || []) {
    const key = row.permissao as PermissaoKey
    overrides[key] = !!row.valor
  }

  const context: CanContext = {
    isDono,
    isSystemCeo: !!role?.is_system || isDono,
    rolePermissions,
    overrides,
    permissions: rolePermissions,
  }

  return {
    officeId,
    isDono,
    isOwner: isOwnerByOffice,
    roleId: (mem?.role_id as string) || role?.id || null,
    role,
    rolePermissions,
    overrides,
    permissions: effectivePermissions(context),
    context,
  }
}

export function usuarioPode(
  p: PermissoesUsuario | null | undefined,
  key: PermissaoKey,
): boolean {
  return can(p?.context, key)
}

export async function ensureDefaultRoles(
  supabase: SupabaseClient,
  officeId: string,
): Promise<void> {
  const { error } = await supabase.rpc('ensure_office_default_roles', {
    p_office_id: officeId,
  })
  if (error) {
    console.warn('ensure_office_default_roles:', error.message)
  }
}

export async function listarCargosEscritorio(
  supabase: SupabaseClient,
  officeId: string,
): Promise<OfficeRoleRow[]> {
  const { data, error } = await supabase
    .from('office_roles')
    .select('*')
    .eq('office_id', officeId)
    .order('nivel', { ascending: false })

  if (error || !data) return []
  return data.map((r) => normalizeRoleRow(r as Record<string, unknown>))
}

export async function carregarOverridesMembro(
  supabase: SupabaseClient,
  officeId: string,
  userId: string,
): Promise<PermissionOverrides> {
  const { data } = await supabase
    .from('member_permission_overrides')
    .select('permissao, valor')
    .eq('office_id', officeId)
    .eq('user_id', userId)
  const out: PermissionOverrides = {}
  for (const row of data || []) {
    out[row.permissao as PermissaoKey] = !!row.valor
  }
  return out
}
