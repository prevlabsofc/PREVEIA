/**
 * Autorização do monitor:
 * - Aprovar/rejeitar: SOMENTE admin_conteudo
 * - Super admin: cópia de avisos + painel leitura
 * - Fallback: se NÃO houver admin_conteudo ativo, super admin pode aprovar
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { isSuperAdmin } from '@/lib/auth/super-admin'
import type { AuthMonitor } from './tipos'

type Client = SupabaseClient<Database>

const STATUS_INATIVO = new Set(['inativo', 'bloqueado', 'excluido'])

function roleEhAdminConteudo(
  role: string | null | undefined,
  papel?: string | null,
): boolean {
  const a = String(role || '')
    .trim()
    .toLowerCase()
  const b = String(papel || '')
    .trim()
    .toLowerCase()
  return a === 'admin_conteudo' || b === 'admin_conteudo'
}

function statusAtivo(status: string | null | undefined): boolean {
  const s = String(status || 'ativo')
    .trim()
    .toLowerCase()
  return !STATUS_INATIVO.has(s)
}

export async function existeAdminConteudoAtivo(
  client: Client,
): Promise<boolean> {
  const { data, error } = await client
    .from('lawyers')
    .select('id, role, status, papel_plataforma')
    .or('role.eq.admin_conteudo,papel_plataforma.eq.admin_conteudo')
    .limit(50)

  if (error) {
    // Soft-fail: legado só por role
    const retry = await client
      .from('lawyers')
      .select('id, role, status, papel_plataforma')
      .ilike('role', 'admin_conteudo')
      .limit(50)
    if (retry.error || !retry.data) return false
    return retry.data.some(
      (r) =>
        roleEhAdminConteudo(
          r.role,
          (r as { papel_plataforma?: string | null }).papel_plataforma,
        ) && statusAtivo(r.status),
    )
  }

  return (data || []).some(
    (r) =>
      roleEhAdminConteudo(
        r.role,
        (r as { papel_plataforma?: string | null }).papel_plataforma,
      ) && statusAtivo(r.status),
  )
}

export async function listarDestinatariosAvisos(
  client: Client,
): Promise<{
  adminConteudoIds: string[]
  superAdminIds: string[]
}> {
  const { data, error } = await client
    .from('lawyers')
    .select('id, role, status, is_super_admin, email, papel_plataforma')
    .limit(500)

  if (error || !data) {
    return { adminConteudoIds: [], superAdminIds: [] }
  }

  const adminConteudoIds: string[] = []
  const superAdminIds: string[] = []

  for (const row of data) {
    if (!statusAtivo(row.status)) continue
    if (
      roleEhAdminConteudo(
        row.role,
        (row as { papel_plataforma?: string | null }).papel_plataforma,
      )
    ) {
      adminConteudoIds.push(row.id)
    }
    if (isSuperAdmin(row)) {
      superAdminIds.push(row.id)
    }
  }

  return { adminConteudoIds, superAdminIds }
}

export async function resolverAuthMonitor(
  client: Client,
  userId: string,
): Promise<AuthMonitor> {
  const { data } = await client
    .from('lawyers')
    .select('id, role, status, is_super_admin, papel_plataforma')
    .eq('id', userId)
    .maybeSingle()

  const isAdminConteudo =
    roleEhAdminConteudo(
      data?.role,
      (data as { papel_plataforma?: string | null } | null)?.papel_plataforma,
    ) && statusAtivo(data?.status)
  const isSuper = isSuperAdmin(data)
  const existe = await existeAdminConteudoAtivo(client)
  const podeAprovar = isAdminConteudo || (isSuper && !existe)
  const somenteLeitura = isSuper && !isAdminConteudo && existe

  return {
    userId,
    isAdminConteudo,
    isSuperAdmin: isSuper,
    podeAprovar,
    somenteLeitura,
    existeAdminConteudoAtivo: existe,
  }
}

/** Gate HTTP: quem pode VER o painel (admin_conteudo ou super admin). */
export function podeVerPainelMonitor(auth: AuthMonitor): boolean {
  return auth.isAdminConteudo || auth.isSuperAdmin
}
