import { createClient, type User } from '@supabase/supabase-js'
import { createServerComponentClient } from '@/lib/supabase/server'
import { requireSuperAdmin, resolveIsSuperAdmin } from '@/lib/auth/super-admin'
import type { Database } from '@/lib/supabase/database.types'

/**
 * Gate para Route Handlers: cookies (SSR) OU Authorization Bearer.
 * 401 se não autenticado; 403 se autenticado mas não super admin.
 */
export async function requireSuperAdminRequest(
  req?: Request,
): Promise<{ ok: true; user: User } | { ok: false; response: Response }> {
  // 1) Sessão via cookies (fetch same-origin do browser)
  try {
    const supabase = await createServerComponentClient()
    const cookieGate = await requireSuperAdmin(supabase)
    if (cookieGate.ok) return cookieGate
    // Se cookie autenticou mas não é admin → 403 imediato
    if (cookieGate.response.status === 403) return cookieGate
  } catch {
    // continua para Bearer
  }

  // 2) Bearer (scripts / clientes API)
  const auth = req?.headers.get('authorization') || ''
  const token = auth.replace(/^Bearer\s+/i, '').trim()
  if (!token) {
    return {
      ok: false,
      response: Response.json({ error: 'unauthorized' }, { status: 401 }),
    }
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anon) {
    return {
      ok: false,
      response: Response.json({ error: 'misconfigured' }, { status: 503 }),
    }
  }

  const supabase = createClient<Database>(url, anon, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser(token)

  if (error || !user) {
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
