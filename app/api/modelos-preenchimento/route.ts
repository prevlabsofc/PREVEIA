/**
 * GET  — lista modelos de preenchimento (próprios + compartilhados)
 * POST — cria ou substitui modelo
 */

import { rateLimit } from '@/lib/rateLimit'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import {
  listarModelosPreenchimento,
  salvarModeloPreenchimento,
} from '@/lib/modelos-preenchimento/repositorio'
import type { ConteudoModeloPreenchimento } from '@/lib/modelos-preenchimento/tipos'
import { sanitizarConteudoModelo } from '@/lib/modelos-preenchimento/extrair'
import { ehChaveDadoCliente } from '@/lib/modelos-preenchimento/schema-campos'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const officeId = contexto.acesso.officeId
  if (!officeId) {
    return Response.json({ modelos: [] })
  }
  const url = new URL(req.url)
  const tipoPeca = url.searchParams.get('tipo_peca') || undefined
  const { data, error } = await listarModelosPreenchimento(
    contexto.sessao.supabase,
    {
      officeId,
      userId: contexto.sessao.user.id,
      tipoPeca,
    },
  )
  if (error) return Response.json({ error }, { status: 500 })
  return Response.json({ modelos: data })
}

function rejeitaChavesCliente(tipoPeca: string, conteudo: ConteudoModeloPreenchimento): string | null {
  for (const k of Object.keys(conteudo.textos || {})) {
    if (ehChaveDadoCliente(k, tipoPeca)) {
      return `Campo não permitido no modelo: ${k}`
    }
  }
  for (const k of Object.keys(conteudo.marcacoes || {})) {
    if (ehChaveDadoCliente(k, tipoPeca)) {
      return `Campo não permitido no modelo: ${k}`
    }
  }
  return null
}

export async function POST(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const ip = req.headers.get('x-forwarded-for') || 'unknown'
  if (!rateLimit(`mpreench:${ip}`, 40, 60000)) {
    return Response.json({ error: 'Muitas requisições.' }, { status: 429 })
  }

  const officeId = contexto.acesso.officeId
  if (!officeId) {
    return Response.json({ error: 'Sem escritório vinculado.' }, { status: 400 })
  }

  const body = (await req.json()) as {
    tipo_peca?: string
    nome?: string
    conteudo?: ConteudoModeloPreenchimento
    padrao?: boolean
    compartilhado?: boolean
    substituir_id?: string | null
    substituir?: boolean
  }

  const tipoPeca = String(body.tipo_peca || '').trim()
  if (!tipoPeca) {
    return Response.json({ error: 'tipo_peca obrigatório' }, { status: 400 })
  }

  const conteudoRaw = body.conteudo || { textos: {}, marcacoes: {} }
  const rejeita = rejeitaChavesCliente(tipoPeca, conteudoRaw)
  if (rejeita) return Response.json({ error: rejeita }, { status: 400 })

  const conteudo = sanitizarConteudoModelo(tipoPeca, conteudoRaw)

  const resultado = await salvarModeloPreenchimento(contexto.sessao.supabase, {
    officeId,
    autorId: contexto.sessao.user.id,
    tipoPeca,
    nome: String(body.nome || ''),
    conteudo,
    padrao: Boolean(body.padrao),
    compartilhado: Boolean(body.compartilhado),
    substituirId: body.substituir ? body.substituir_id || null : null,
  })

  if (resultado.error === 'duplicate') {
    const dupId =
      'duplicateId' in resultado && typeof resultado.duplicateId === 'string'
        ? resultado.duplicateId
        : undefined
    return Response.json(
      {
        error: 'duplicate',
        duplicateId: dupId,
      },
      { status: 409 },
    )
  }
  if (resultado.error) {
    return Response.json({ error: resultado.error }, { status: 400 })
  }
  return Response.json({ modelo: resultado.data })
}