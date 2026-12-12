import { registrarAcessoPortal } from '@/lib/portal/acesso'
import { PORTAL_LGPD_VERSAO } from '@/lib/portal/shared'
import {
  adminPortal,
  buscarLinkPorToken,
  statusEfetivoLink,
} from '@/lib/portal/server'
import {
  atrasoUniforme,
  ipDaRequisicao,
  userAgentDaRequisicao,
} from '@/lib/portal/tokens'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const ERRO_GENERICO = { error: 'link_indisponivel' as const }

export async function POST(
  req: Request,
  ctx: { params: Promise<{ token: string }> },
) {
  const started = Date.now()
  try {
    const { token } = await ctx.params
    const link = await buscarLinkPorToken(token)

    if (!link) {
      await atrasoUniforme(Math.max(0, 90 - (Date.now() - started)))
      return Response.json(ERRO_GENERICO, { status: 404 })
    }

    const status = await statusEfetivoLink(link)
    if (status !== 'ativo') {
      await atrasoUniforme(Math.max(0, 90 - (Date.now() - started)))
      return Response.json(ERRO_GENERICO, { status: 404 })
    }

    if (!link.identity_confirmed_at) {
      await atrasoUniforme(Math.max(0, 90 - (Date.now() - started)))
      return Response.json(
        { error: 'precisa_identidade' },
        { status: 403 },
      )
    }

    if (link.lgpd_aceito_em) {
      await atrasoUniforme(Math.max(0, 90 - (Date.now() - started)))
      return Response.json({ ok: true, ja_aceito: true })
    }

    const body = await req.json().catch(() => ({}))
    if (body?.aceitar !== true) {
      return Response.json({ error: 'aceite_obrigatorio' }, { status: 400 })
    }

    const admin = adminPortal()
    const ip = ipDaRequisicao(req)

    await admin
      .from('portal_cliente_links')
      .update({
        lgpd_aceito_em: new Date().toISOString(),
        lgpd_aceito_ip: ip,
        lgpd_versao: PORTAL_LGPD_VERSAO,
      })
      .eq('id', link.id)

    await registrarAcessoPortal(admin, {
      linkId: link.id,
      clientId: link.client_id,
      officeId: link.office_id,
      acao: 'lgpd_aceite',
      ip,
      userAgent: userAgentDaRequisicao(req),
      meta: { versao: PORTAL_LGPD_VERSAO },
    })

    await atrasoUniforme(Math.max(0, 90 - (Date.now() - started)))
    return Response.json({ ok: true })
  } catch {
    await atrasoUniforme(Math.max(0, 90 - (Date.now() - started)))
    return Response.json(ERRO_GENERICO, { status: 404 })
  }
}
