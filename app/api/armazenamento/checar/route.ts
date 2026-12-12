/**
 * POST — checa espaço e cotas por tipo ANTES do upload (fonte da verdade no servidor).
 */

import { rateLimit } from '@/lib/rateLimit'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { checarUploadAntes } from '@/lib/armazenamento/uso'
import {
  HREF_COMPRAR_ESPACO,
  HREF_GERENCIAR_ARMAZENAMENTO,
} from '@/lib/armazenamento/tipos'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const ip = req.headers.get('x-forwarded-for') || 'unknown'
  if (!rateLimit(`arm-checar:${ip}`, 120, 60000)) {
    return Response.json({ error: 'Muitas requisições.' }, { status: 429 })
  }

  const body = (await req.json().catch(() => null)) as {
    name?: string
    size?: number
    mime?: string
  } | null

  const name = String(body?.name || '').trim()
  const size = Number(body?.size)
  if (!name || !Number.isFinite(size) || size < 0) {
    return Response.json({ error: 'name e size obrigatórios' }, { status: 400 })
  }

  const resultado = await checarUploadAntes(
    contexto.sessao.supabase,
    contexto.sessao.user.id,
    { name, size, type: body?.mime },
  )

  if (!resultado.ok) {
    const status = resultado.codigo === 'espaco_cheio' ? 403 : 400
    return Response.json(
      {
        ok: false,
        codigo: resultado.codigo,
        message: resultado.message,
        error: resultado.message,
        uso: resultado.uso || null,
        hrefGerenciar: HREF_GERENCIAR_ARMAZENAMENTO,
        hrefComprar: HREF_COMPRAR_ESPACO,
      },
      { status },
    )
  }

  return Response.json({
    ok: true,
    tipo: resultado.tipo,
    uso: resultado.uso,
  })
}
