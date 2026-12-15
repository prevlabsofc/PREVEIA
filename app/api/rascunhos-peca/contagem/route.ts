import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { contarRascunhosPecaUsuario } from '@/lib/rascunhos-peca/repositorio'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const total = await contarRascunhosPecaUsuario(
    contexto.sessao.supabase,
    contexto.sessao.user.id,
  )
  return Response.json({ total })
}