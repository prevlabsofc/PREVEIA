import { createAdminClient } from '@/lib/supabase/admin'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { carregarClienteDoEscritorio } from '@/lib/portal/server'
import { asRows } from '@/lib/supabase/as-db-patch'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type RecadoRow = {
  id: string
  texto: string
  created_at: string
  lido_em: string | null
}

export async function GET(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (!contexto.acesso.acessoTotal && !contexto.acesso.legado) {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }

  const clientId = new URL(req.url).searchParams.get('client_id') || ''
  if (!UUID.test(clientId)) {
    return Response.json({ error: 'id_invalido' }, { status: 400 })
  }

  const cliente = await carregarClienteDoEscritorio(
    contexto.sessao.supabase,
    clientId,
    contexto.sessao.user.id,
  )
  if (!cliente) return Response.json({ error: 'nao_encontrado' }, { status: 404 })

  const { data } = await createAdminClient()
    .from('portal_recados')
    .select('id, texto, created_at, lido_em')
    .eq('client_id', clientId)
    .order('created_at', { ascending: false })
    .limit(30)

  return Response.json({ recados: asRows<RecadoRow[]>(data || []) })
}

export async function POST(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (!contexto.acesso.acessoTotal && !contexto.acesso.legado) {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }

  const body = await req.json().catch(() => ({}))
  const clientId = typeof body?.client_id === 'string' ? body.client_id : ''
  const texto = String(body?.texto || '').trim().slice(0, 500)

  if (!UUID.test(clientId)) {
    return Response.json({ error: 'id_invalido' }, { status: 400 })
  }
  if (!texto) {
    return Response.json({ error: 'texto_obrigatorio' }, { status: 400 })
  }

  const cliente = await carregarClienteDoEscritorio(
    contexto.sessao.supabase,
    clientId,
    contexto.sessao.user.id,
  )
  if (!cliente) return Response.json({ error: 'nao_encontrado' }, { status: 404 })

  const { data, error } = await createAdminClient()
    .from('portal_recados')
    .insert({
      client_id: clientId,
      office_id: cliente.office_id || contexto.acesso.officeId || null,
      texto,
      created_by: contexto.sessao.user.id,
    })
    .select('id, texto, created_at, lido_em')
    .single()

  if (error || !data) {
    return Response.json({ error: 'falha_criar' }, { status: 500 })
  }
  return Response.json({ ok: true, recado: data })
}

export async function DELETE(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (!contexto.acesso.acessoTotal && !contexto.acesso.legado) {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }

  const clientId = new URL(req.url).searchParams.get('client_id') || ''
  const id = new URL(req.url).searchParams.get('id') || ''
  if (!UUID.test(clientId) || !UUID.test(id)) {
    return Response.json({ error: 'id_invalido' }, { status: 400 })
  }

  const cliente = await carregarClienteDoEscritorio(
    contexto.sessao.supabase,
    clientId,
    contexto.sessao.user.id,
  )
  if (!cliente) return Response.json({ error: 'nao_encontrado' }, { status: 404 })

  await createAdminClient()
    .from('portal_recados')
    .delete()
    .eq('id', id)
    .eq('client_id', clientId)

  return Response.json({ ok: true })
}
