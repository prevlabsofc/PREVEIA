import { sessaoComAcesso } from '@/lib/permissions/sessao'
import {
  excluirRascunhoPeca,
  obterRascunhoPeca,
  renomearRascunhoPeca,
} from '@/lib/rascunhos-peca/repositorio'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

export async function GET(req: Request, { params }: Params) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const { id } = await params
  const { data, error } = await obterRascunhoPeca(contexto.sessao.supabase, id)
  if (error === 'not_found') return Response.json({ error }, { status: 404 })
  if (error) return Response.json({ error }, { status: 500 })
  return Response.json({ rascunho: data })
}

export async function PATCH(req: Request, { params }: Params) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const { id } = await params
  const body = (await req.json()) as { titulo?: string }
  const titulo = String(body.titulo || '').trim()
  if (!titulo) return Response.json({ error: 'titulo obrigatório' }, { status: 400 })
  const { ok, error } = await renomearRascunhoPeca(contexto.sessao.supabase, {
    userId: contexto.sessao.user.id,
    id,
    titulo,
  })
  if (error) return Response.json({ error }, { status: 500 })
  if (!ok) return Response.json({ error: 'not_found' }, { status: 404 })
  return Response.json({ ok: true })
}

export async function DELETE(req: Request, { params }: Params) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const { id } = await params
  const { ok, error } = await excluirRascunhoPeca(contexto.sessao.supabase, {
    userId: contexto.sessao.user.id,
    id,
  })
  if (error) return Response.json({ error }, { status: 500 })
  if (!ok) return Response.json({ error: 'not_found' }, { status: 404 })
  return Response.json({ ok: true })
}