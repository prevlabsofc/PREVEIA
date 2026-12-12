/**
 * DELETE body { ids: string[] } — move para lixeira (libera espaço na hora).
 * POST  body { acao: 'restaurar'|'apagar_definitivo', ids: string[] }
 */

import { rateLimit } from '@/lib/rateLimit'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import {
  apagarDefinitivo,
  moverParaLixeira,
  restaurarDaLixeira,
} from '@/lib/armazenamento/uso'
import {
  HREF_COMPRAR_ESPACO,
  HREF_GERENCIAR_ARMAZENAMENTO,
} from '@/lib/armazenamento/tipos'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function idsDoBody(body: { ids?: unknown; id?: unknown }): string[] {
  if (Array.isArray(body.ids)) {
    return body.ids.map((x) => String(x)).filter(Boolean)
  }
  if (body.id) return [String(body.id)]
  return []
}

export async function DELETE(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const ip = req.headers.get('x-forwarded-for') || 'unknown'
  if (!rateLimit(`arm-del:${ip}`, 60, 60000)) {
    return Response.json({ error: 'Muitas requisições.' }, { status: 429 })
  }

  const body = (await req.json().catch(() => ({}))) as { ids?: unknown; id?: unknown }
  const ids = idsDoBody(body)
  if (!ids.length) {
    return Response.json({ error: 'ids obrigatório' }, { status: 400 })
  }

  let liberado = 0
  const erros: string[] = []
  for (const id of ids) {
    const res = await moverParaLixeira(contexto.sessao.supabase, {
      userId: contexto.sessao.user.id,
      arquivoId: id,
    })
    if (res.ok) liberado += res.liberado
    else erros.push(res.error)
  }

  return Response.json({
    ok: erros.length === 0,
    liberado,
    erros: erros.length ? erros : undefined,
  })
}

export async function POST(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const ip = req.headers.get('x-forwarded-for') || 'unknown'
  if (!rateLimit(`arm-acao:${ip}`, 60, 60000)) {
    return Response.json({ error: 'Muitas requisições.' }, { status: 429 })
  }

  const body = (await req.json().catch(() => ({}))) as {
    acao?: string
    ids?: unknown
    id?: unknown
  }
  const ids = idsDoBody(body)
  if (!ids.length) {
    return Response.json({ error: 'ids obrigatório' }, { status: 400 })
  }

  const acao = String(body.acao || '')

  if (acao === 'restaurar') {
    const erros: string[] = []
    for (const id of ids) {
      const res = await restaurarDaLixeira(contexto.sessao.supabase, {
        userId: contexto.sessao.user.id,
        arquivoId: id,
      })
      if (!res.ok) {
        if (res.codigo === 'espaco_cheio') {
          return Response.json(
            {
              ok: false,
              codigo: 'espaco_cheio',
              error: res.error,
              hrefGerenciar: HREF_GERENCIAR_ARMAZENAMENTO,
              hrefComprar: HREF_COMPRAR_ESPACO,
            },
            { status: 403 },
          )
        }
        erros.push(res.error)
      }
    }
    return Response.json({ ok: erros.length === 0, erros: erros.length ? erros : undefined })
  }

  if (acao === 'apagar_definitivo') {
    const erros: string[] = []
    for (const id of ids) {
      const res = await apagarDefinitivo(contexto.sessao.supabase, {
        arquivoId: id,
        removerStorage: true,
      })
      if (!res.ok) erros.push(res.error)
    }
    return Response.json({ ok: erros.length === 0, erros: erros.length ? erros : undefined })
  }

  return Response.json({ error: 'acao inválida' }, { status: 400 })
}
