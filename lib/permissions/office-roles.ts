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
import { legacyToOfficeRole } from '@/lib/escritorio'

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
  roleId: null,
  role: null,
  rolePermissions: {},
  overrides: {},
  permissions: {},
  context: { isDono: false, rolePermissions: {}, overrides: {}, permissions: {} },
}

/** Carrega cargo + overrides + permissões efetivas do usuário. */
export async function carregarPermissoesUsuario(
  supabase: SupabaseClient,
  userId: string,
): Promise<PermissoesUsuario> {
  const { data: me } = await supabase
    .from('lawyers')
    .select('id, office_id, office_role')
    .eq('id', userId)
    .maybeSingle()

  if (!me?.office_id) return VAZIO

  const isDonoLegacy = legacyToOfficeRole(me.office_role) === 'dono'

  const { data: mem } = await supabase
    .from('office_members')
    .select('role, role_id, display_name')
    .eq('office_id', me.office_id)
    .eq('lawyer_id', userId)
    .maybeSingle()

  const isDono = mem?.role === 'dono' || isDonoLegacy

  let role: OfficeRoleRow | null = null
  if (mem?.role_id) {
    const { data: roleRow } = await supabase
      .from('office_roles')
      .select('*')
      .eq('id', mem.role_id)
      .maybeSingle()
    if (roleRow) role = normalizeRoleRow(roleRow as Record<string, unknown>)
  }

  const rolePermissions = isDono
    ? { ...ALL_PERMISSIONS_TRUE }
    : role?.permissoes || {}

  const overrides: PermissionOverrides = {}
  const { data: overrideRows } = await supabase
    .from('member_permission_overrides')
    .select('permissao, valor')
    .eq('office_id', me.office_id)
    .eq('user_id', userId)

  for (const row of overrideRows || []) {
    const key = row.permissao as PermissaoKey
    overrides[key] = !!row.valor
  }

  const context: CanContext = {
    isDono,
    isSystemCeo: !!role?.is_system,
    rolePermissions,
    overrides,
    permissions: rolePermissions,
  }

  return {
    officeId: me.office_id as string,
    isDono,
    roleId: (mem?.role_id as string) || null,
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
