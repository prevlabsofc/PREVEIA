/**
 * Permissões de escritório (cargos em `office_roles` + overrides individuais).
 * Dimensão separada de `lawyers.cargo` (acesso a dados de cliente) e de
 * `lawyers.office_role` legado (owner/member).
 *
 * Resolução: override individual > permissão do cargo.
 * CEO/Dono sempre liberado.
 */

export const PERMISSOES = {
  edit_office: 'Editar dados do escritório',
  invite_members: 'Convidar e remover membros',
  create_assign_tasks: 'Criar e atribuir tarefas para outros',
  view_all_tasks: 'Ver tarefas de todos',
  generate_petitions: 'Gerar petições',
  generate_contracts: 'Gerar contratos e procurações',
  view_all_clients: 'Ver todos os clientes do escritório',
  move_clients: 'Mover clientes entre escritórios',
  access_controladoria: 'Acessar Controladoria',
  access_financeiro: 'Acessar financeiro',
} as const

export type PermissaoKey = keyof typeof PERMISSOES

export const PERMISSAO_KEYS = Object.keys(PERMISSOES) as PermissaoKey[]

export type OfficeRolePermissions = Partial<Record<PermissaoKey, boolean>>

/** null = herdar do cargo; true = permitir; false = bloquear */
export type OverrideValor = boolean | null

export type PermissionOverrides = Partial<Record<PermissaoKey, boolean>>

export type CanContext = {
  /** CEO/Dono do escritório — sempre liberado. */
  isDono?: boolean
  /** Permissões efetivas do cargo (sem overrides). */
  rolePermissions?: OfficeRolePermissions | null
  /** Alias legado — mesmas permissões efetivas já mescladas. */
  permissions?: OfficeRolePermissions | null
  /** Overrides individuais: true/false. Ausência = herdar. */
  overrides?: PermissionOverrides | null
  /** Cargo de sistema CEO. */
  isSystemCeo?: boolean
} | null | undefined

export const ALL_PERMISSIONS_TRUE: OfficeRolePermissions = {
  edit_office: true,
  invite_members: true,
  create_assign_tasks: true,
  view_all_tasks: true,
  generate_petitions: true,
  generate_contracts: true,
  view_all_clients: true,
  move_clients: true,
  access_controladoria: true,
  access_financeiro: true,
}

/**
 * Resolve permissão efetiva: override individual > cargo.
 * CEO/Dono / isSystemCeo → sempre true.
 */
export function can(user: CanContext, permission: PermissaoKey): boolean {
  if (!user) return false
  if (user.isDono || user.isSystemCeo) return true

  const overrides = user.overrides
  if (overrides && Object.prototype.hasOwnProperty.call(overrides, permission)) {
    return !!overrides[permission]
  }

  if (user.permissions && Object.prototype.hasOwnProperty.call(user.permissions, permission)) {
    return !!user.permissions[permission]
  }

  return !!user.rolePermissions?.[permission]
}

/** Mescla cargo + overrides em mapa efetivo (útil para UI/debug). */
export function effectivePermissions(user: CanContext): OfficeRolePermissions {
  const base: OfficeRolePermissions = {
    ...(user?.rolePermissions || {}),
    ...(user?.permissions || {}),
  }
  if (user?.isDono || user?.isSystemCeo) return { ...ALL_PERMISSIONS_TRUE }
  const out: OfficeRolePermissions = { ...base }
  if (user?.overrides) {
    for (const key of PERMISSAO_KEYS) {
      if (Object.prototype.hasOwnProperty.call(user.overrides, key)) {
        out[key] = !!user.overrides[key]
      }
    }
  }
  return out
}

export function parsePermissions(raw: unknown): OfficeRolePermissions {
  if (!raw || typeof raw !== 'object') return {}
  const out: OfficeRolePermissions = {}
  for (const key of PERMISSAO_KEYS) {
    if ((raw as Record<string, unknown>)[key] === true) out[key] = true
    else if ((raw as Record<string, unknown>)[key] === false) out[key] = false
  }
  return out
}

export type OfficeRoleRow = {
  id: string
  office_id: string
  nome: string
  cor: string
  nivel: number
  permissoes: OfficeRolePermissions
  is_system: boolean
}

export function normalizeRoleRow(row: Record<string, unknown>): OfficeRoleRow {
  return {
    id: String(row.id),
    office_id: String(row.office_id),
    nome: String(row.nome || ''),
    cor: String(row.cor || '#D4AF37'),
    nivel: Number(row.nivel) || 0,
    permissoes: parsePermissions(row.permissoes),
    is_system: !!row.is_system,
  }
}
