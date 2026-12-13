/**
 * Atribui/remove papel_plataforma (ex.: admin_conteudo). Só super admin.
 */

import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { requireSuperAdminRequest } from '@/lib/auth/require-super-admin-request'
import { asDbPatch } from '@/lib/supabase/as-db-patch'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const PAPEIS = new Set(['admin_conteudo', ''])

export async function PATCH(req: NextRequest) {
  const gate = await requireSuperAdminRequest(req)
  if (!gate.ok) return gate.response

  const body = (await req.json().catch(() => null)) as {
    user_id?: string
    papel_plataforma?: string | null
  } | null

  const userId = String(body?.user_id || '').trim()
  if (!userId || !/^[0-9a-f-]{36}$/i.test(userId)) {
    return NextResponse.json({ error: 'user_id_invalido' }, { status: 400 })
  }

  const raw = body?.papel_plataforma
  const papel =
    raw == null || String(raw).trim() === ''
      ? null
      : String(raw).trim().toLowerCase()

  if (papel !== null && !PAPEIS.has(papel)) {
    return NextResponse.json({ error: 'papel_invalido' }, { status: 400 })
  }

  const patch: Record<string, unknown> = {
    papel_plataforma: papel,
  }
  // Mantém legado role alinhado quando é admin_conteudo
  if (papel === 'admin_conteudo') {
    patch.role = 'admin_conteudo'
  } else if (papel === null) {
    // Só limpa role se era admin_conteudo
    const { data: atual } = await supabaseAdmin
      .from('lawyers')
      .select('role, papel_plataforma')
      .eq('id', userId)
      .maybeSingle()
    if (
      atual &&
      String(atual.role || '').toLowerCase() === 'admin_conteudo'
    ) {
      patch.role = null
    }
  }

  const { data, error } = await supabaseAdmin
    .from('lawyers')
    .update(asDbPatch<'lawyers'>(patch))
    .eq('id', userId)
    .select('id, name, email, role, papel_plataforma, is_super_admin, status')
    .maybeSingle()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ ok: true, lawyer: data })
}
