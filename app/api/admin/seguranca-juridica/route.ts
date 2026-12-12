/**
 * GET /api/admin/seguranca-juridica — checklist das travas (F3-12).
 * Super Admin only.
 */

import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { isSuperAdmin } from '@/lib/auth/super-admin'
import { montarChecklistSegurancaJuridica } from '@/lib/admin/seguranca-juridica'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) {
      return Response.json({ error: 'unauthorized' }, { status: 401 })
    }

    const { data: lawyer } = await contexto.sessao.supabase
      .from('lawyers')
      .select('id, is_super_admin')
      .eq('id', contexto.sessao.user.id)
      .maybeSingle()

    if (!lawyer || !isSuperAdmin(lawyer)) {
      return Response.json({ error: 'forbidden' }, { status: 403 })
    }

    const checklist = await montarChecklistSegurancaJuridica()
    return Response.json(checklist)
  } catch (e) {
    console.error('[admin/seguranca-juridica]', e)
    return Response.json(
      { error: e instanceof Error ? e.message : 'erro' },
      { status: 500 },
    )
  }
}
