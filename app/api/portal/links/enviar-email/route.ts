import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { enviarEmailPortal } from '@/lib/portal/email'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

  if (!contexto.acesso.acessoTotal && !contexto.acesso.legado) {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }

  const body = await req.json().catch(() => ({}))
  const to = typeof body?.to === 'string' ? body.to.trim() : ''
  const url = typeof body?.url === 'string' ? body.url.trim() : ''
  const nome = typeof body?.nome === 'string' ? body.nome : null
  const escritorio = typeof body?.escritorio === 'string' ? body.escritorio : null

  if (!to || !url || !url.includes('/portal/')) {
    return Response.json({ error: 'dados_invalidos' }, { status: 400 })
  }

  const ok = await enviarEmailPortal({
    to,
    nomeCliente: nome,
    escritorio,
    url,
  })

  if (!ok) return Response.json({ error: 'falha_envio' }, { status: 502 })
  return Response.json({ ok: true })
}
