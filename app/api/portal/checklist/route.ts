import { createAdminClient } from '@/lib/supabase/admin'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { carregarClienteDoEscritorio } from '@/lib/portal/server'
import { asRows } from '@/lib/supabase/as-db-patch'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type ItemRow = {
  id: string
  titulo: string
  descricao: string | null
  ordem: number
  obrigatorio: boolean
  status: string
  created_at: string
  updated_at: string
}

async function exigirCliente(req: Request, clientId: string) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return { error: Response.json({ error: 'unauthorized' }, { status: 401 }) }
  if (!contexto.acesso.acessoTotal && !contexto.acesso.legado) {
    return { error: Response.json({ error: 'forbidden' }, { status: 403 }) }
  }
  if (!UUID.test(clientId)) {
    return { error: Response.json({ error: 'id_invalido' }, { status: 400 }) }
  }
  const cliente = await carregarClienteDoEscritorio(
    contexto.sessao.supabase,
    clientId,
    contexto.sessao.user.id,
  )
  if (!cliente) {
    return { error: Response.json({ error: 'nao_encontrado' }, { status: 404 }) }
  }
  return { contexto, cliente }
}

export async function GET(req: Request) {
  const clientId = new URL(req.url).searchParams.get('client_id') || ''
  const gate = await exigirCliente(req, clientId)
  if ('error' in gate && gate.error) return gate.error

  const { data } = await createAdminClient()
    .from('portal_checklist_itens')
    .select('id, titulo, descricao, ordem, obrigatorio, status, created_at, updated_at')
    .eq('client_id', clientId)
    .order('ordem', { ascending: true })

  return Response.json({ itens: asRows<ItemRow[]>(data || []) })
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}))
  const clientId = typeof body?.client_id === 'string' ? body.client_id : ''
  const gate = await exigirCliente(req, clientId)
  if ('error' in gate && gate.error) return gate.error
  const { contexto, cliente } = gate

  const titulo = String(body?.titulo || '').trim().slice(0, 200)
  if (!titulo) return Response.json({ error: 'titulo_obrigatorio' }, { status: 400 })

  const officeId = cliente.office_id || contexto.acesso.officeId || null
  const ordem =
    typeof body?.ordem === 'number' && Number.isFinite(body.ordem)
      ? Math.floor(body.ordem)
      : 999

  const { data, error } = await createAdminClient()
    .from('portal_checklist_itens')
    .insert({
      client_id: clientId,
      office_id: officeId,
      titulo,
      descricao: typeof body?.descricao === 'string' ? body.descricao.slice(0, 500) : null,
      ordem,
      obrigatorio: body?.obrigatorio !== false,
      status: 'pendente',
      created_by: contexto.sessao.user.id,
    })
    .select('id, titulo, descricao, ordem, obrigatorio, status, created_at, updated_at')
    .single()

  if (error || !data) {
    return Response.json({ error: 'falha_criar' }, { status: 500 })
  }
  return Response.json({ ok: true, item: data })
}

export async function PATCH(req: Request) {
  const body = await req.json().catch(() => ({}))
  const clientId = typeof body?.client_id === 'string' ? body.client_id : ''
  const itemId = typeof body?.id === 'string' ? body.id : ''
  const gate = await exigirCliente(req, clientId)
  if ('error' in gate && gate.error) return gate.error
  if (!UUID.test(itemId)) {
    return Response.json({ error: 'id_invalido' }, { status: 400 })
  }

  const patch: {
    updated_at: string
    titulo?: string
    descricao?: string | null
    ordem?: number
    obrigatorio?: boolean
    status?: string
  } = {
    updated_at: new Date().toISOString(),
  }
  if (typeof body?.titulo === 'string' && body.titulo.trim()) {
    patch.titulo = body.titulo.trim().slice(0, 200)
  }
  if (typeof body?.descricao === 'string') {
    patch.descricao = body.descricao.slice(0, 500)
  }
  if (typeof body?.ordem === 'number' && Number.isFinite(body.ordem)) {
    patch.ordem = Math.floor(body.ordem)
  }
  if (typeof body?.obrigatorio === 'boolean') patch.obrigatorio = body.obrigatorio
  if (
    typeof body?.status === 'string' &&
    ['pendente', 'enviado', 'aprovado'].includes(body.status)
  ) {
    patch.status = body.status
  }

  const { data, error } = await createAdminClient()
    .from('portal_checklist_itens')
    .update(patch)
    .eq('id', itemId)
    .eq('client_id', clientId)
    .select('id, titulo, descricao, ordem, obrigatorio, status, created_at, updated_at')
    .single()

  if (error || !data) {
    return Response.json({ error: 'falha_atualizar' }, { status: 500 })
  }
  return Response.json({ ok: true, item: data })
}

export async function DELETE(req: Request) {
  const clientId = new URL(req.url).searchParams.get('client_id') || ''
  const itemId = new URL(req.url).searchParams.get('id') || ''
  const gate = await exigirCliente(req, clientId)
  if ('error' in gate && gate.error) return gate.error
  if (!UUID.test(itemId)) {
    return Response.json({ error: 'id_invalido' }, { status: 400 })
  }

  await createAdminClient()
    .from('portal_checklist_itens')
    .delete()
    .eq('id', itemId)
    .eq('client_id', clientId)

  return Response.json({ ok: true })
}
