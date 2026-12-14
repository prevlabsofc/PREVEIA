import { createServerComponentClient } from '@/lib/supabase/server'
import {
  apagarClienteExemplo,
  limparExemplosDoEscopo,
} from '@/lib/cliente-exemplo'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * DELETE — remove cliente de exemplo + documentos fictícios.
 * Sem `client_id` (ou `todos: true`): limpa todos os exemplos do escopo.
 */
export async function DELETE(req: Request) {
  const supabase = await createServerComponentClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  const body = (await req.json().catch(() => ({}))) as {
    client_id?: string
    todos?: boolean
  }
  const clientId = String(body.client_id || '').trim()
  const limparTodos = Boolean(body.todos) || !clientId

  const { data: lawyer } = await supabase
    .from('lawyers')
    .select('id, office_id')
    .eq('id', user.id)
    .maybeSingle()

  if (limparTodos) {
    const result = await limparExemplosDoEscopo(supabase, {
      lawyerId: user.id,
      officeId: (lawyer?.office_id as string | null) || null,
    })
    if (!result.ok) {
      return Response.json({ error: result.error }, { status: 400 })
    }
    return Response.json({
      ok: true,
      clientes: result.clientes,
      documentos: result.documentos,
    })
  }

  const result = await apagarClienteExemplo(supabase, {
    clientId,
    lawyerId: user.id,
  })

  if (!result.ok) {
    return Response.json({ error: result.error }, { status: 400 })
  }

  return Response.json({ ok: true })
}
