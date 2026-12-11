import { carregarPermissoesUsuario, usuarioPode } from '@/lib/permissions/office-roles'
import { sessaoDaRequisicao } from '@/lib/permissions/sessao'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

/**
 * POST /api/clientes/[id]/mover
 * Body: { destino_office_id: string }
 */
export async function POST(req: Request, ctx: Ctx) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const { id } = await ctx.params
  if (!id) return Response.json({ error: 'id_obrigatorio' }, { status: 400 })

  let body: { destino_office_id?: string }
  try {
    body = (await req.json()) as { destino_office_id?: string }
  } catch {
    return Response.json({ error: 'payload_invalido' }, { status: 400 })
  }

  const destino = String(body.destino_office_id || '').trim()
  if (!destino) {
    return Response.json({ error: 'destino_obrigatorio' }, { status: 400 })
  }

  const { data: cliente, error: cliErr } = await sessao.supabase
    .from('clients')
    .select('id, office_id, lawyer_id, name')
    .eq('id', id)
    .maybeSingle()

  if (cliErr || !cliente) {
    return Response.json({ error: 'cliente_nao_encontrado' }, { status: 404 })
  }

  const origemId = (cliente.office_id as string | null) || null
  const permsOrigem = await carregarPermissoesUsuario(
    sessao.supabase,
    sessao.user.id,
    origemId,
  )
  const permsDestino = await carregarPermissoesUsuario(
    sessao.supabase,
    sessao.user.id,
    destino,
  )

  const podeMover =
    usuarioPode(permsOrigem, 'move_clients') ||
    usuarioPode(permsOrigem, 'view_all_clients') ||
    permsOrigem.isDono ||
    (origemId === null && cliente.lawyer_id === sessao.user.id)

  if (!podeMover) {
    return Response.json({ error: 'sem_permissao' }, { status: 403 })
  }

  if (!permsDestino.officeId && destino) {
    // ainda assim tenta RPC — can_access_office valida no banco
  }

  const { data, error } = await sessao.supabase.rpc('mover_cliente_escritorio', {
    p_client_id: id,
    p_destino_office_id: destino,
  })

  if (error) {
    const msg = error.message || ''
    if (/cpf_duplicado/i.test(msg)) {
      return Response.json({ error: 'cpf_duplicado_destino' }, { status: 409 })
    }
    if (/sem_acesso/i.test(msg)) {
      return Response.json({ error: 'sem_acesso' }, { status: 403 })
    }
    if (/PGRST202|42883|does not exist/i.test(msg)) {
      // Fallback sem RPC: update direto + nota
      const { error: upErr } = await sessao.supabase
        .from('clients')
        .update({ office_id: destino })
        .eq('id', id)
      if (upErr) {
        return Response.json({ error: 'erro_gravacao', detalhe: upErr.message }, { status: 500 })
      }
      await sessao.supabase.from('client_notes').insert({
        client_id: id,
        lawyer_id: sessao.user.id,
        texto: `Escritório alterado para ${destino}`,
      })
      return Response.json({ ok: true, fallback: true })
    }
    return Response.json({ error: 'erro_mover', detalhe: msg }, { status: 500 })
  }

  return Response.json({ ok: true, result: data })
}
