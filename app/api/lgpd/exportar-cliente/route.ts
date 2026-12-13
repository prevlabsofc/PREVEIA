/**
 * GET /api/lgpd/exportar-cliente?clientId= — JSON dos dados do cliente (titular).
 */

import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import { asRows } from '@/lib/supabase/as-db-patch'
import { montarExportacaoCliente } from '@/lib/lgpd/exportar-cliente'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  const clientId = new URL(req.url).searchParams.get('clientId')?.trim() || ''
  if (!clientId) {
    return Response.json({ error: 'clientId obrigatório' }, { status: 400 })
  }

  const { data: clienteRaw, error: cErr } = await sessao.supabase
    .from('clients')
    .select('id, name, office_id, lawyer_id')
    .eq('id', clientId)
    .maybeSingle()

  if (cErr || !clienteRaw) {
    return Response.json(
      { error: cErr?.message || 'Cliente não encontrado' },
      { status: 404 },
    )
  }

  const cliente = asRows<{
    id: string
    name: string | null
    office_id: string | null
    lawyer_id: string | null
  }>(clienteRaw)

  let autorizado = cliente.lawyer_id === sessao.user.id
  if (cliente.office_id) {
    const { data: office } = await sessao.supabase
      .from('offices')
      .select('owner_id')
      .eq('id', cliente.office_id)
      .maybeSingle()
    if (
      office &&
      asRows<{ owner_id: string | null }>(office).owner_id === sessao.user.id
    ) {
      autorizado = true
    }
  }

  if (!autorizado) {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }

  const result = await montarExportacaoCliente(sessao.supabase, clientId)
  if (!result.ok) {
    return Response.json({ error: result.erro }, { status: 500 })
  }

  return Response.json({
    ok: true,
    pacote: result.pacote,
  })
}
