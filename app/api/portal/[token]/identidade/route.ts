import { registrarAcessoPortal } from '@/lib/portal/acesso'
import {
  adminPortal,
  buscarLinkPorToken,
  carregarClienteAdmin,
  statusEfetivoLink,
} from '@/lib/portal/server'
import {
  atrasoUniforme,
  confirmarIdentidade,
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
      await atrasoUniforme(Math.max(0, 120 - (Date.now() - started)))
      return Response.json(ERRO_GENERICO, { status: 404 })
    }

    const status = await statusEfetivoLink(link)
    if (status !== 'ativo') {
      await atrasoUniforme(Math.max(0, 120 - (Date.now() - started)))
      return Response.json(ERRO_GENERICO, { status: 404 })
    }

    if (link.identity_confirmed_at) {
      await atrasoUniforme(Math.max(0, 120 - (Date.now() - started)))
      return Response.json({ ok: true, ja_confirmado: true })
    }

    const body = await req.json().catch(() => ({}))
    const cliente = await carregarClienteAdmin(link.client_id)
    if (!cliente) {
      await atrasoUniforme(Math.max(0, 120 - (Date.now() - started)))
      return Response.json(ERRO_GENERICO, { status: 404 })
    }

    const result = confirmarIdentidade({
      cpfCliente: cliente.cpf,
      birthDateCliente: cliente.birth_date,
      cpf4: typeof body?.cpf4 === 'string' ? body.cpf4 : null,
      birthDate: typeof body?.birth_date === 'string' ? body.birth_date : null,
    })

    const admin = adminPortal()
    const ip = ipDaRequisicao(req)
    const ua = userAgentDaRequisicao(req)

    if (!result.ok) {
      await registrarAcessoPortal(admin, {
        linkId: link.id,
        clientId: link.client_id,
        officeId: link.office_id,
        acao: 'identidade_falha',
        ip,
        userAgent: ua,
      })
      await atrasoUniforme(Math.max(0, 120 - (Date.now() - started)))
      return Response.json(
        { error: 'identidade_invalida', message: 'Dados não conferem. Tente de novo.' },
        { status: 403 },
      )
    }

    await admin
      .from('portal_cliente_links')
      .update({
        identity_confirmed_at: new Date().toISOString(),
        identity_method: result.method,
      })
      .eq('id', link.id)

    await registrarAcessoPortal(admin, {
      linkId: link.id,
      clientId: link.client_id,
      officeId: link.office_id,
      acao: 'identidade_ok',
      ip,
      userAgent: ua,
      meta: { method: result.method },
    })

    await atrasoUniforme(Math.max(0, 120 - (Date.now() - started)))
    return Response.json({ ok: true, method: result.method })
  } catch {
    await atrasoUniforme(Math.max(0, 120 - (Date.now() - started)))
    return Response.json(ERRO_GENERICO, { status: 404 })
  }
}
