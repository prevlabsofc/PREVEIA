import { urlAssinadaTemporaria } from '@/lib/armazenamento'
import { registrarAcessoPortal } from '@/lib/portal/acesso'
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
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Devolve URL assinada temporária de um upload do próprio portal. */
export async function GET(
  req: Request,
  ctx: { params: Promise<{ token: string }> },
) {
  const started = Date.now()
  try {
    const { token } = await ctx.params
    const uploadId = new URL(req.url).searchParams.get('upload_id') || ''

    const link = await buscarLinkPorToken(token)
    if (!link || !UUID.test(uploadId)) {
      await atrasoUniforme(Math.max(0, 90 - (Date.now() - started)))
      return Response.json(ERRO_GENERICO, { status: 404 })
    }

    const status = await statusEfetivoLink(link)
    if (
      status !== 'ativo' ||
      !link.identity_confirmed_at ||
      !link.lgpd_aceito_em
    ) {
      await atrasoUniforme(Math.max(0, 90 - (Date.now() - started)))
      return Response.json(ERRO_GENERICO, { status: 404 })
    }

    const admin = adminPortal()
    const { data: upload } = await admin
      .from('portal_uploads')
      .select('id, bucket, path, nome, client_id')
      .eq('id', uploadId)
      .eq('client_id', link.client_id)
      .maybeSingle()

    if (!upload) {
      await atrasoUniforme(Math.max(0, 90 - (Date.now() - started)))
      return Response.json(ERRO_GENERICO, { status: 404 })
    }

    const signedUrl = await urlAssinadaTemporaria(admin, {
      bucket: upload.bucket,
      path: upload.path,
      expiresIn: 3600,
    })

    if (!signedUrl) {
      return Response.json({ error: 'falha_url' }, { status: 500 })
    }

    await registrarAcessoPortal(admin, {
      linkId: link.id,
      clientId: link.client_id,
      officeId: link.office_id,
      acao: 'arquivo_url',
      ip: ipDaRequisicao(req),
      userAgent: userAgentDaRequisicao(req),
      meta: { upload_id: uploadId },
    })

    await atrasoUniforme(Math.max(0, 90 - (Date.now() - started)))
    return Response.json(
      {
        url: signedUrl,
        nome: upload.nome,
        expires_in: 3600,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch {
    await atrasoUniforme(Math.max(0, 90 - (Date.now() - started)))
    return Response.json(ERRO_GENERICO, { status: 404 })
  }
}
