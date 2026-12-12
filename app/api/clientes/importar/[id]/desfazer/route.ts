import { rateLimit } from '@/lib/rateLimit'
import { sessaoComAcesso } from '@/lib/permissions/sessao'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const JANELA_MS = 24 * 60 * 60 * 1000

export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })
    if (!contexto.acesso.acessoTotal) {
      return Response.json({ error: 'Sem permissão.' }, { status: 403 })
    }

    const ip = req.headers.get('x-forwarded-for') || 'unknown'
    if (!rateLimit(ip, 10, 60_000)) {
      return Response.json({ error: 'Muitas requisições.' }, { status: 429 })
    }

    const { id } = await ctx.params
    if (!id) return Response.json({ error: 'id_obrigatorio' }, { status: 400 })

    const { sessao } = contexto
    const { data: imp, error } = await sessao.supabase
      .from('client_imports')
      .select('*')
      .eq('id', id)
      .maybeSingle()

    if (error || !imp) {
      return Response.json({ error: 'Importação não encontrada.' }, { status: 404 })
    }
    if (imp.status === 'undone') {
      return Response.json({ error: 'Importação já desfeita.' }, { status: 400 })
    }
    if (imp.imported_by !== sessao.user.id && !contexto.acesso.acessoTotal) {
      return Response.json({ error: 'Só quem importou pode desfazer.' }, { status: 403 })
    }

    const createdAt = new Date(imp.created_at).getTime()
    if (Date.now() - createdAt > JANELA_MS) {
      return Response.json(
        { error: 'Prazo de 24h para desfazer já expirou.' },
        { status: 400 },
      )
    }

    const ids = (imp.client_ids as string[]) || []
    // Remove clientes criados nesta importação (lista em client_imports.client_ids).
    // Coluna clients.import_id não está no tipo estrito — filtro por ids do import.
    if (ids.length) {
      const { error: delErr } = await sessao.supabase
        .from('clients')
        .delete()
        .in('id', ids)

      if (delErr) {
        console.error('[clientes/importar/desfazer] delete:', delErr.message)
        return Response.json({ error: delErr.message }, { status: 500 })
      }
    }

    await sessao.supabase
      .from('client_imports')
      .update({ status: 'undone', undone_at: new Date().toISOString() })
      .eq('id', id)

    return Response.json({ ok: true, removidos: ids.length })
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : 'erro_interno' },
      { status: 500 },
    )
  }
}
