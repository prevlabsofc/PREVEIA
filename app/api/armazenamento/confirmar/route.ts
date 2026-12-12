/**
 * POST — registra arquivo no banco após upload bem-sucedido no Storage.
 * Soma no uso (espaço) e na cota mensal por tipo.
 */

import { rateLimit } from '@/lib/rateLimit'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { registrarArquivoAposUpload } from '@/lib/armazenamento/uso'
import type { ContextoArmazenamento } from '@/lib/armazenamento/tipos'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const CONTEXTOS: ContextoArmazenamento[] = [
  'ia',
  'chat',
  'peticao',
  'cliente',
  'modelo',
  'prova',
  'outro',
]

export async function POST(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const ip = req.headers.get('x-forwarded-for') || 'unknown'
  if (!rateLimit(`arm-confirmar:${ip}`, 60, 60000)) {
    return Response.json({ error: 'Muitas requisições.' }, { status: 429 })
  }

  const body = (await req.json().catch(() => null)) as {
    path?: string
    nome?: string
    mime?: string
    size?: number
    bucket?: string
    clientId?: string | null
    contexto?: string
  } | null

  const path = String(body?.path || '').trim()
  const nome = String(body?.nome || '').trim()
  const mime = String(body?.mime || 'application/octet-stream')
  const size = Number(body?.size)

  if (!path || !nome || !Number.isFinite(size) || size < 0) {
    return Response.json(
      { error: 'path, nome e size obrigatórios' },
      { status: 400 },
    )
  }

  const ctxRaw = String(body?.contexto || 'ia')
  const ctx = CONTEXTOS.includes(ctxRaw as ContextoArmazenamento)
    ? (ctxRaw as ContextoArmazenamento)
    : 'outro'

  const res = await registrarArquivoAposUpload(contexto.sessao.supabase, {
    userId: contexto.sessao.user.id,
    path,
    nome,
    mime,
    sizeBytes: size,
    bucket: body?.bucket,
    clientId: body?.clientId ?? null,
    contexto: ctx,
  })

  if (!res.ok) {
    const status = res.error.includes('Espaço cheio') ? 403 : 400
    return Response.json({ ok: false, error: res.error }, { status })
  }

  return Response.json({ ok: true, arquivo: res.arquivo })
}
