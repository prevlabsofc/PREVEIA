import type { SupabaseClient, User } from '@supabase/supabase-js'

export type SuperAdminFields = {
  role?: string | null
  is_super_admin?: boolean | null
} | null | undefined

/**
 * Fonte da verdade: `lawyers.is_super_admin === true`.
 *
 * NÃO usar cargo/office_role de escritório (CEO / Dono / owner) — isso é
 * dono do escritório, não super admin da plataforma Marple.
 *
 * `role === 'super_admin'` só como legado quando a flag ainda é null
 * (coluna ausente no select). Se a flag for false, NUNCA promove por role.
 */
export function isSuperAdmin(lawyer: SuperAdminFields): boolean {
  if (!lawyer) return false
  if (lawyer.is_super_admin === true) return true
  if (lawyer.is_super_admin === false) return false
  // Legado: flag null/undefined + role de plataforma (não é CEO de escritório).
  return lawyer.role === 'super_admin'
}

/** Alias explícito para UI/menu — mesma regra que `isSuperAdmin`. */
export function getIsSuperAdmin(lawyer: SuperAdminFields): boolean {
  return isSuperAdmin(lawyer)
}

/**
 * Resolve super admin no servidor (proxy / layout / APIs).
 * Prefere RPC `is_super_admin()`; fallback na linha de `lawyers`.
 * Nunca interpreta office_role/cargo.
 */
export async function resolveIsSuperAdmin(
  supabase: SupabaseClient,
  userId: string,
): Promise<boolean> {
  const { data: rpcData, error: rpcErr } = await supabase.rpc('is_super_admin')
  if (!rpcErr && typeof rpcData === 'boolean') {
    return rpcData
  }

  const withFlag = await supabase
    .from('lawyers')
    .select('role, is_super_admin')
    .eq('id', userId)
    .maybeSingle()

  if (!withFlag.error) {
    return isSuperAdmin(withFlag.data)
  }

  // Coluna boolean pode não existir em ambientes antigos — só `role`.
  const roleOnly = await supabase
    .from('lawyers')
    .select('role')
    .eq('id', userId)
    .maybeSingle()

  return isSuperAdmin(roleOnly.data)
}

/**
 * Gate para Route Handlers: exige sessão + super admin.
 * Retorna 401 se não autenticado, 403 se não for super admin.
 */
export async function requireSuperAdmin(
  supabase: SupabaseClient,
): Promise<
  | { ok: true; user: User }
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

  const allowed = await resolveIsSuperAdmin(supabase, user.id)
  if (!allowed) {
    return {
      ok: false,
      response: Response.json({ error: 'forbidden' }, { status: 403 }),
    }
  }

  return { ok: true, user }
}

/**
 * Após login: super admin → /escolha; onboarding pendente → chat 1º uso; senão /dashboard.
 * Nunca retorna `/admin` — admin só após escolha explícita do super admin.
 * Prefira `resolvePostLoginPath` quando houver `?next=` ou `onboarding_done`.
 */
export function postLoginPath(
  lawyer: SuperAdminFields & { onboarding_done?: boolean | null },
): string {
  // Import dinâmico evitado: espelha resolvePostLoginPath sem next.
  if (isSuperAdmin(lawyer)) return '/escolha'
  if (lawyer?.onboarding_done === false) return '/onboarding'
  return '/dashboard'
}
