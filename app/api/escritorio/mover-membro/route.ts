import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import {
  officeIdRaizDe,
  usuarioPodeGerenciarGrupo,
  usuarioPodeGerenciarUnidade,
} from '@/lib/escritorio-grupo'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * POST /api/escritorio/mover-membro
 * Body: { lawyer_id, from_office_id, to_office_id, manter_origem?: boolean }
 */
export async function POST(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  let body: {
    lawyer_id?: string
    from_office_id?: string
    to_office_id?: string
    manter_origem?: boolean
    role?: string
  }
  try {
    body = await req.json()
  } catch {
    return Response.json({ error: 'payload_invalido' }, { status: 400 })
  }

  const lawyerId = String(body.lawyer_id || '').trim()
  const fromId = String(body.from_office_id || '').trim()
  const toId = String(body.to_office_id || '').trim()
  if (!lawyerId || !fromId || !toId) {
    return Response.json({ error: 'campos_obrigatorios' }, { status: 400 })
  }
  if (fromId === toId) {
    return Response.json({ ok: true, unchanged: true })
  }

  const [{ data: from }, { data: to }] = await Promise.all([
    sessao.supabase
      .from('offices')
      .select('id, parent_office_id, owner_id')
      .eq('id', fromId)
      .maybeSingle(),
    sessao.supabase
      .from('offices')
      .select('id, parent_office_id, owner_id')
      .eq('id', toId)
      .maybeSingle(),
  ])

  if (!from || !to) {
    return Response.json({ error: 'unidade_invalida' }, { status: 404 })
  }

  const raizFrom = officeIdRaizDe(from)
  const raizTo = officeIdRaizDe(to)
  if (raizFrom !== raizTo) {
    return Response.json({ error: 'unidades_de_grupos_diferentes' }, { status: 400 })
  }

  const podeOrigem = await usuarioPodeGerenciarUnidade(
    sessao.supabase,
    sessao.user.id,
    fromId,
  )
  const podeDestino = await usuarioPodeGerenciarUnidade(
    sessao.supabase,
    sessao.user.id,
    toId,
  )
  const podeGrupo = await usuarioPodeGerenciarGrupo(
    sessao.supabase,
    sessao.user.id,
    raizFrom,
  )
  if (!podeGrupo && !(podeOrigem && podeDestino)) {
    return Response.json({ error: 'sem_permissao' }, { status: 403 })
  }

  // Não remove o dono da matriz
  if (from.owner_id === lawyerId && !from.parent_office_id && !body.manter_origem) {
    return Response.json({ error: 'nao_pode_remover_dono_matriz' }, { status: 400 })
  }

  const role = body.role === 'gestor' ? 'gestor' : 'advogado'

  const { error: insErr } = await sessao.supabase.from('office_members').upsert(
    {
      office_id: toId,
      lawyer_id: lawyerId,
      role,
    },
    { onConflict: 'office_id,lawyer_id' },
  )
  if (insErr) return Response.json({ error: insErr.message }, { status: 500 })

  if (!body.manter_origem) {
    const { error: delErr } = await sessao.supabase
      .from('office_members')
      .delete()
      .eq('office_id', fromId)
      .eq('lawyer_id', lawyerId)
    if (delErr) return Response.json({ error: delErr.message }, { status: 500 })
  }

  // Se o ativo era a origem, muda para destino
  const { data: me } = await sessao.supabase
    .from('lawyers')
    .select('office_id')
    .eq('id', lawyerId)
    .maybeSingle()

  if (me?.office_id === fromId) {
    const { data: dest } = await sessao.supabase
      .from('offices')
      .select('nome')
      .eq('id', toId)
      .maybeSingle()
    await sessao.supabase
      .from('lawyers')
      .update({ office_id: toId, office_name: dest?.nome || null })
      .eq('id', lawyerId)
  }

  return Response.json({ ok: true })
}
