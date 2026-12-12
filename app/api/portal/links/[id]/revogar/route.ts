import { createAdminClient } from '@/lib/supabase/admin'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { carregarClienteDoEscritorio } from '@/lib/portal/server'
import { registrarAcessoPortal } from '@/lib/portal/acesso'
import { ipDaRequisicao, userAgentDaRequisicao } from '@/lib/portal/tokens'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const { sessao, acesso } = contexto
  if (!acesso.acessoTotal && !acesso.legado) {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }

  const { id } = await ctx.params
  if (!UUID.test(id)) {
    return Response.json({ error: 'id_invalido' }, { status: 400 })
  }

  const admin = createAdminClient()
  const { data: link } = await admin
    .from('portal_cliente_links')
    .select('id, client_id, office_id, status')
    .eq('id', id)
    .maybeSingle()

  if (!link) return Response.json({ error: 'nao_encontrado' }, { status: 404 })

  const cliente = await carregarClienteDoEscritorio(
    sessao.supabase,
    link.client_id,
    sessao.user.id,
  )
  if (!cliente) return Response.json({ error: 'forbidden' }, { status: 403 })

  const agora = new Date().toISOString()
  await admin
    .from('portal_cliente_links')
    .update({ status: 'revogado', revoked_at: agora })
    .eq('id', id)

  await registrarAcessoPortal(admin, {
    linkId: id,
    clientId: link.client_id,
    officeId: link.office_id,
    acao: 'revogado',
    ip: ipDaRequisicao(req),
    userAgent: userAgentDaRequisicao(req),
  })

  return Response.json({ ok: true })
}
