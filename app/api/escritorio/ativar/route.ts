import { sessaoDaRequisicao } from '@/lib/permissions/sessao'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * POST /api/escritorio/ativar
 * Body: { office_id: string }
 * Atualiza lawyers.office_id (escritório ativo) se o usuário tiver acesso.
 */
export async function POST(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  let body: { office_id?: string }
  try {
    body = (await req.json()) as { office_id?: string }
  } catch {
    return Response.json({ error: 'payload_invalido' }, { status: 400 })
  }

  const officeId = String(body.office_id || '').trim()
  if (!officeId) {
    return Response.json({ error: 'office_id_obrigatorio' }, { status: 400 })
  }

  const { data: office } = await sessao.supabase
    .from('offices')
    .select('id, nome, is_active, parent_office_id')
    .eq('id', officeId)
    .maybeSingle()

  if (!office) return Response.json({ error: 'nao_encontrado' }, { status: 404 })
  if (office.is_active === false) {
    return Response.json({ error: 'unidade_inativa' }, { status: 400 })
  }

  // can_access via select RLS; se não veio, tenta membership
  const { data: mem } = await sessao.supabase
    .from('office_members')
    .select('office_id')
    .eq('office_id', officeId)
    .eq('lawyer_id', sessao.user.id)
    .maybeSingle()

  let ok = !!mem
  if (!ok && office.parent_office_id) {
    const { data: parentMem } = await sessao.supabase
      .from('office_members')
      .select('role')
      .eq('office_id', office.parent_office_id)
      .eq('lawyer_id', sessao.user.id)
      .in('role', ['dono', 'gestor'])
      .maybeSingle()
    ok = !!parentMem
  }
  if (!ok) {
    const { data: me } = await sessao.supabase
      .from('lawyers')
      .select('is_super_admin')
      .eq('id', sessao.user.id)
      .maybeSingle()
    ok = !!me?.is_super_admin
  }
  if (!ok) return Response.json({ error: 'sem_acesso' }, { status: 403 })

  const { error } = await sessao.supabase
    .from('lawyers')
    .update({
      office_id: officeId,
      office_name: office.nome || null,
    })
    .eq('id', sessao.user.id)

  if (error) return Response.json({ error: error.message }, { status: 500 })

  return Response.json({
    ok: true,
    office_id: officeId,
    office_nome: office.nome,
  })
}
