import { sessaoDaRequisicao } from '@/lib/permissions/sessao'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

export async function PATCH(req: Request, ctx: Ctx) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const { id } = await ctx.params
  let body: { read?: boolean; ocultar?: boolean } = {}
  try {
    body = await req.json()
  } catch {
    body = { read: true }
  }

  const patch: Record<string, unknown> = {}
  if (body.ocultar) {
    patch.ocultada_em = new Date().toISOString()
    patch.read = true
    patch.lida_em = new Date().toISOString()
  } else if (body.read === false) {
    patch.read = false
    patch.lida_em = null
  } else {
    patch.read = true
    patch.lida_em = new Date().toISOString()
    patch.unread_count = 0
  }

  const uid = sessao.user.id
  const { data, error } = await sessao.supabase
    .from('notifications')
    .update(patch)
    .eq('id', id)
    .eq('lawyer_id', uid)
    .select('*')
    .maybeSingle()

  if (error) {
    const fb = await sessao.supabase
      .from('notifications')
      .update({ read: patch.read === true })
      .eq('id', id)
      .eq('lawyer_id', uid)
      .select('*')
      .maybeSingle()
    if (fb.error) return Response.json({ error: fb.error.message }, { status: 500 })
    return Response.json({ item: fb.data })
  }

  return Response.json({ item: data })
}

export async function DELETE(req: Request, ctx: Ctx) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const { id } = await ctx.params
  const uid = sessao.user.id

  // Soft delete preferido
  const { error } = await sessao.supabase
    .from('notifications')
    .update({
      ocultada_em: new Date().toISOString(),
      read: true,
      lida_em: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('lawyer_id', uid)

  if (error) {
    await sessao.supabase.from('notifications').delete().eq('id', id).eq('lawyer_id', uid)
  }

  return Response.json({ ok: true })
}
