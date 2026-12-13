/**
 * Papel admin_conteudo (Fernando) + acesso ao painel /admin filtrado.
 * Fonte: lawyers.papel_plataforma (legado: lawyers.role).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { isSuperAdmin } from '@/lib/auth/super-admin'

const STATUS_INATIVO = new Set(['inativo', 'bloqueado', 'excluido', 'suspended'])

/** Itens do menu /admin permitidos para admin_conteudo (não super). */
export const ADMIN_CONTEUDO_MENU_IDS = new Set([
  'modelos_prontos',
  'curso_conteudo',
  'base_juridica',
  'fila_modelos',
  'monitor_fontes',
  'orientacoes',
  'cartilhas',
  'faq_chat',
])

export const ADMIN_CONTEUDO_ROTAS = [
  '/admin/modelos-prontos',
  '/admin/curso',
  '/admin/monitor',
  '/admin', // shell — tabs filtradas no client
] as const

export function isAdminConteudoRole(
  roleOrPapel: string | null | undefined,
): boolean {
  return String(roleOrPapel || '').trim().toLowerCase() === 'admin_conteudo'
}

export function statusLawyerAtivo(status: string | null | undefined): boolean {
  const s = String(status || 'ativo').trim().toLowerCase()
  if (s === 'active') return true
  return !STATUS_INATIVO.has(s)
}

export type LawyerAdminFields = {
  role?: string | null
  papel_plataforma?: string | null
  status?: string | null
  is_super_admin?: boolean | null
} | null | undefined

export function isAdminConteudoLawyer(lawyer: LawyerAdminFields): boolean {
  if (!lawyer) return false
  if (!statusLawyerAtivo(lawyer.status)) return false
  return (
    isAdminConteudoRole(lawyer.papel_plataforma) ||
    isAdminConteudoRole(lawyer.role)
  )
}

/** Super admin OU admin de conteúdo (acesso ao layout /admin). */
export function podeAcessarAdminPanel(lawyer: LawyerAdminFields): boolean {
  if (!lawyer) return false
  if (isSuperAdmin(lawyer)) return true
  return isAdminConteudoLawyer(lawyer)
}

export async function resolveIsAdminConteudo(
  supabase: SupabaseClient,
  userId: string,
): Promise<boolean> {
  const { data } = await supabase
    .from('lawyers')
    .select('role, status, papel_plataforma')
    .eq('id', userId)
    .maybeSingle()
  return isAdminConteudoLawyer(data)
}

/** Pode acessar /admin (super OU admin_conteudo). */
export async function resolvePodeAcessarAdminMonitor(
  supabase: SupabaseClient,
  userId: string,
): Promise<boolean> {
  const { data } = await supabase
    .from('lawyers')
    .select('role, status, is_super_admin, papel_plataforma')
    .eq('id', userId)
    .maybeSingle()
  return podeAcessarAdminPanel(data)
}

export async function resolveAdminAccess(
  supabase: SupabaseClient,
  userId: string,
): Promise<{
  isSuper: boolean
  isAdminConteudo: boolean
  podeAdmin: boolean
}> {
  const { data } = await supabase
    .from('lawyers')
    .select('role, status, is_super_admin, papel_plataforma')
    .eq('id', userId)
    .maybeSingle()
  const isSuper = isSuperAdmin(data)
  const isAdminConteudo = isAdminConteudoLawyer(data)
  return {
    isSuper,
    isAdminConteudo,
    podeAdmin: isSuper || isAdminConteudo,
  }
}

/** Gate HTTP: admin_conteudo ou super. */
export async function requireAdminConteudo(
  supabase: SupabaseClient,
): Promise<
  | { ok: true; userId: string; isSuper: boolean }
  | { ok: false; response: Response }
> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return {
      ok: false,
      response: Response.json({ error: 'unauthorized' }, { status: 401 }),
    }
  }
  const access = await resolveAdminAccess(supabase, user.id)
  if (!access.podeAdmin) {
    return {
      ok: false,
      response: Response.json({ error: 'forbidden' }, { status: 403 }),
    }
  }
  return { ok: true, userId: user.id, isSuper: access.isSuper }
}

export function filtrarMenuAdminPorPapel<T extends { id: string }>(
  sections: { title: string; items: T[] }[],
  opts: { isSuper: boolean; isAdminConteudo: boolean },
): { title: string; items: T[] }[] {
  if (opts.isSuper) return sections
  if (!opts.isAdminConteudo) return []
  return sections
    .map((s) => ({
      ...s,
      items: s.items.filter((i) => ADMIN_CONTEUDO_MENU_IDS.has(i.id)),
    }))
    .filter((s) => s.items.length > 0)
}
