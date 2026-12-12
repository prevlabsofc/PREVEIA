import { createServerComponentClient } from '@/lib/supabase/server'
import { apagarClienteExemplo } from '@/lib/cliente-exemplo'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * DELETE — remove cliente de exemplo + documentos fictícios.
 */
export async function DELETE(req: Request) {
  const supabase = await createServerComponentClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  const body = (await req.json().catch(() => ({}))) as { client_id?: string }
  const clientId = String(body.client_id || '').trim()
  if (!clientId) {
    return Response.json({ error: 'client_id obrigatório' }, { status: 400 })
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
