/**
 * GET  — lista rascunhos do usuário
 * POST — cria ou atualiza rascunho (body.id opcional)
 */

import { rateLimit } from '@/lib/rateLimit'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import {
  listarRascunhosPeca,
  salvarRascunhoPeca,
} from '@/lib/rascunhos-peca/repositorio'
import { parseDadosRascunhoPeca } from '@/lib/rascunhos-peca/serializar'
import type { DadosRascunhoPeca } from '@/lib/rascunhos-peca/tipos'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const url = new URL(req.url)
  const tipoPeca = url.searchParams.get('tipo_peca') || undefined
  const busca = url.searchParams.get('busca') || undefined
  const limiteRaw = url.searchParams.get('limite')
  const limite = limiteRaw ? Math.min(Number(limiteRaw) || 0, 100) : undefined

  const { data, error } = await listarRascunhosPeca(contexto.sessao.supabase, {
    userId: contexto.sessao.user.id,
    tipoPeca,
    busca,
  })
  if (error) return Response.json({ error }, { status: 500 })
  const lista = limite && data ? data.slice(0, limite) : data
  return Response.json({ rascunhos: lista, total: data?.length ?? 0 })
}

export async function POST(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const ip = req.headers.get('x-forwarded-for') || 'unknown'
  if (!rateLimit(`rasc-peca:${ip}`, 60, 60000)) {
    return Response.json({ error: 'Muitas requisições.' }, { status: 429 })
  }

  const officeId = contexto.acesso.officeId
  if (!officeId) {
    return Response.json({ error: 'Sem escritório vinculado.' }, { status: 400 })
  }

  const body = (await req.json()) as {
    id?: string | null
    tipo_peca?: string
    titulo?: string
    dados?: DadosRascunhoPeca
  }

  const tipoPeca = String(body.tipo_peca || '').trim()
  if (!tipoPeca) {
    return Response.json({ error: 'tipo_peca obrigatório' }, { status: 400 })
  }

  const dados = body.dados ? parseDadosRascunhoPeca(body.dados) : null
  if (!dados) {
    return Response.json({ error: 'dados inválidos' }, { status: 400 })
  }

  const { data, error } = await salvarRascunhoPeca(contexto.sessao.supabase, {
    userId: contexto.sessao.user.id,
    officeId,
    id: body.id || null,
    tipoPeca,
    titulo: String(body.titulo || '').trim() || tipoPeca,
    dados,
  })
  if (error) return Response.json({ error }, { status: error === 'not_found' ? 404 : 500 })
  return Response.json({ rascunho: data })
}