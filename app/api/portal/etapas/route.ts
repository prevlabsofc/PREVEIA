import { createAdminClient } from '@/lib/supabase/admin'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { carregarClienteDoEscritorio } from '@/lib/portal/server'
import { garantirEtapasPadrao } from '@/lib/portal/seed'
import { asRows } from '@/lib/supabase/as-db-patch'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type EtapaRow = {
  id: string
  chave: string
  titulo: string
  ordem: number
  status: string
  updated_at: string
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

  const admin = createAdminClient()
  await garantirEtapasPadrao(admin, {
    clientId,
    officeId: cliente.office_id || contexto.acesso.officeId || null,
    updatedBy: contexto.sessao.user.id,
  })

  const { data } = await admin
    .from('portal_etapas')
    .select('id, chave, titulo, ordem, status, updated_at')
    .eq('client_id', clientId)
    .order('ordem', { ascending: true })

  return Response.json({ etapas: asRows<EtapaRow[]>(data || []) })
}

/** Atualiza status de uma etapa; se 'atual', demove as demais. */
export async function PATCH(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (!contexto.acesso.acessoTotal && !contexto.acesso.legado) {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }

  const body = await req.json().catch(() => ({}))
  const clientId = typeof body?.client_id === 'string' ? body.client_id : ''
  const etapaId = typeof body?.id === 'string' ? body.id : ''
  const status = typeof body?.status === 'string' ? body.status : ''

  if (!UUID.test(clientId) || !UUID.test(etapaId)) {
    return Response.json({ error: 'id_invalido' }, { status: 400 })
  }
  if (!['pendente', 'atual', 'concluida'].includes(status)) {
    return Response.json({ error: 'status_invalido' }, { status: 400 })
  }

  const cliente = await carregarClienteDoEscritorio(
    contexto.sessao.supabase,
    clientId,
    contexto.sessao.user.id,
  )
  if (!cliente) return Response.json({ error: 'nao_encontrado' }, { status: 404 })

  const admin = createAdminClient()
  const agora = new Date().toISOString()

  if (status === 'atual') {
    await admin
      .from('portal_etapas')
      .update({ status: 'pendente', updated_at: agora })
      .eq('client_id', clientId)
      .eq('status', 'atual')
  }

  const { data, error } = await admin
    .from('portal_etapas')
    .update({
      status,
      updated_by: contexto.sessao.user.id,
      updated_at: agora,
    })
    .eq('id', etapaId)
    .eq('client_id', clientId)
    .select('id, chave, titulo, ordem, status, updated_at')
    .single()

  if (error || !data) {
    return Response.json({ error: 'falha_atualizar' }, { status: 500 })
  }

  return Response.json({ ok: true, etapa: data })
}
