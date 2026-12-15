import { sessaoComAcesso } from '@/lib/permissions/sessao'
import {
  atualizarModeloPreenchimento,
  excluirModeloPreenchimento,
  obterModeloPreenchimento,
} from '@/lib/modelos-preenchimento/repositorio'
import type { ConteudoModeloPreenchimento } from '@/lib/modelos-preenchimento/tipos'
import { sanitizarConteudoModelo } from '@/lib/modelos-preenchimento/extrair'
import { ehChaveDadoCliente } from '@/lib/modelos-preenchimento/schema-campos'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(_req: Request, ctx: Ctx) {
  const contexto = await sessaoComAcesso(_req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const { id } = await ctx.params
  const { data, error } = await obterModeloPreenchimento(
    contexto.sessao.supabase,
    id,
  )
  if (error === 'not_found') return Response.json({ error: 'not_found' }, { status: 404 })
  if (error) return Response.json({ error }, { status: 500 })
  return Response.json({ modelo: data })
}

export async function PATCH(req: Request, ctx: Ctx) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const officeId = contexto.acesso.officeId
  if (!officeId) return Response.json({ error: 'Sem escritório.' }, { status: 400 })

  const { id } = await ctx.params
  const body = (await req.json()) as {
    nome?: string
    conteudo?: ConteudoModeloPreenchimento
    padrao?: boolean
    compartilhado?: boolean
  }

  const { data: atual } = await obterModeloPreenchimento(
    contexto.sessao.supabase,
    id,
  )
  if (!atual) return Response.json({ error: 'not_found' }, { status: 404 })

  const tipoPeca = atual.tipo_peca
  if (body.conteudo) {
    for (const k of Object.keys(body.conteudo.textos || {})) {
      if (ehChaveDadoCliente(k, tipoPeca)) {
        return Response.json({ error: `Campo não permitido: ${k}` }, { status: 400 })
      }
    }
    body.conteudo = sanitizarConteudoModelo(tipoPeca, body.conteudo)
  }

  const { data, error } = await atualizarModeloPreenchimento(
    contexto.sessao.supabase,
    id,
    body,
    { officeId, autorId: contexto.sessao.user.id },
  )
  if (error) return Response.json({ error }, { status: 400 })
  return Response.json({ modelo: data })
}

export async function DELETE(req: Request, ctx: Ctx) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const { id } = await ctx.params
  const { error } = await excluirModeloPreenchimento(
    contexto.sessao.supabase,
    id,
  )
  if (error) return Response.json({ error }, { status: 400 })
  return Response.json({ ok: true })
}