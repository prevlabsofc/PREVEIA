/**
 * POST /api/lgpd/apagar-cliente — apaga anexos, resumos, histórico IA e
 * documentos não assinados do cliente (confirmação dupla no body).
 */

import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import {
  createAdminClient,
  tryCreateAdminClient,
} from '@/lib/supabase/admin'
import { asRows } from '@/lib/supabase/as-db-patch'
import { apagarDadosCliente } from '@/lib/lgpd/exclusao'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

export async function POST(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  const body = (await req.json().catch(() => ({}))) as {
    clientId?: string
    confirmacao1?: string
    confirmacao2?: string
  }

  const clientId = typeof body.clientId === 'string' ? body.clientId.trim() : ''
  if (!clientId) {
    return Response.json({ error: 'clientId obrigatório' }, { status: 400 })
  }

  // Confirmação dupla: frases exatas exigidas pela UI
  if (
    body.confirmacao1 !== 'APAGAR DADOS' ||
    body.confirmacao2 !== 'CONFIRMO EXCLUSAO'
  ) {
    return Response.json(
      {
        error:
          'Confirmação dupla inválida. Digite exatamente as frases pedidas.',
      },
      { status: 400 },
    )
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

  // Autorização: dono do escritório ou advogado responsável / criador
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
    return Response.json(
      { error: 'Sem permissão para apagar dados deste cliente.' },
      { status: 403 },
    )
  }

  if (!tryCreateAdminClient()) {
    return Response.json(
      { error: 'SUPABASE_SERVICE_ROLE_KEY ausente' },
      { status: 503 },
    )
  }

  const admin = createAdminClient()
  const result = await apagarDadosCliente({
    admin,
    clientId,
    officeId: cliente.office_id,
    acionadoPor: sessao.user.id,
    origem: 'manual',
  })

  return Response.json({
    ok: result.ok,
    resumo: result.resumo,
    logId: result.logId,
    error: result.erro,
  })
}
