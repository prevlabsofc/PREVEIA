import { mesclarClientesLocal } from '@/lib/clientes-mesclar'
import { sessaoComAcesso } from '@/lib/permissions/sessao'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function POST(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const { sessao, acesso } = contexto
  if (!acesso.acessoTotal) {
    return Response.json({ error: 'cargo_sem_permissao' }, { status: 403 })
  }

  let corpo: { principal_id?: string; duplicado_ids?: string[] }
  try {
    corpo = (await req.json()) as { principal_id?: string; duplicado_ids?: string[] }
  } catch {
    return Response.json({ error: 'payload_invalido' }, { status: 400 })
  }

  const principalId = String(corpo.principal_id || '')
  const duplicadoIds = Array.isArray(corpo.duplicado_ids)
    ? corpo.duplicado_ids.map(String).filter((id) => UUID.test(id))
    : []

  if (!UUID.test(principalId) || !duplicadoIds.length) {
    return Response.json({ error: 'payload_invalido' }, { status: 400 })
  }

  // Preferência: RPC no banco (transacional). Fallback: mescla via cliente.
  const { data: rpcData, error: rpcError } = await sessao.supabase.rpc('mesclar_clientes_duplicados', {
    p_principal_id: principalId,
    p_duplicado_ids: duplicadoIds,
  })

  if (!rpcError) {
    return Response.json({ ok: true, resultado: rpcData })
  }

  const rpcAusente =
    rpcError.code === 'PGRST202' ||
    rpcError.code === '42883' ||
    /mesclar_clientes_duplicados|Could not find the function/i.test(rpcError.message)

  if (!rpcAusente) {
    return Response.json(
      { error: 'erro_mescla', detalhe: rpcError.message },
      { status: 400 }
    )
  }

  try {
    const resultado = await mesclarClientesLocal(sessao.supabase, principalId, duplicadoIds)
    return Response.json({ ok: true, resultado, via: 'fallback' })
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'erro_mescla'
    return Response.json({ error: msg }, { status: 400 })
  }
}
