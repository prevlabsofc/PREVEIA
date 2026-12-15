import { asDbPatch } from '@/lib/supabase/as-db-patch'
/**
 * GET / DELETE / PATCH de um modelo pessoal.
 */

import { sessaoComAcesso } from '@/lib/permissions/sessao'
import {
  listarUsosModelo,
  listarVersoesModelo,
  normalizeModeloPessoal,
  obterModeloPessoal,
} from '@/lib/modelos-pessoais/repositorio'
import { listarRevisoesDoModelo } from '@/lib/modelos-pessoais/revisao-repositorio'
import { BUCKET_MODELOS_PESSOAIS, type VisibilidadeModeloPessoal } from '@/lib/modelos-pessoais/tipos'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const { id } = await ctx.params
  const { data, error } = await obterModeloPessoal(contexto.sessao.supabase, id)
  if (error) return Response.json({ error }, { status: 500 })
  if (!data) return Response.json({ error: 'Não encontrado' }, { status: 404 })

  const url = new URL(req.url)
  if (url.searchParams.get('versoes') === '1') {
    const versoes = await listarVersoesModelo(contexto.sessao.supabase, id)
    return Response.json({ modelo: data, versoes: versoes.data })
  }
  if (url.searchParams.get('revisoes') === '1') {
    const revisoes = await listarRevisoesDoModelo(contexto.sessao.supabase, id)
    return Response.json({ modelo: data, revisoes: revisoes.data })
  }
  if (url.searchParams.get('usos') === '1') {
    const usos = await listarUsosModelo(contexto.sessao.supabase, id)
    return Response.json({
      modelo: data,
      usos: usos.data,
      usos_count: data.usos_count ?? usos.data.length,
    })
  }
  return Response.json({ modelo: data })
}

export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const { id } = await ctx.params
  const { sessao, acesso } = contexto
  const { supabase, user } = sessao

  const { data: atual, error: errGet } = await supabase
    .from('modelos_pessoais')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  if (errGet || !atual) {
    return Response.json({ error: errGet?.message || 'Não encontrado' }, { status: 404 })
  }

  const autor = String(atual.autor_id || atual.lawyer_id)
  const isDono = acesso.officeRole === 'owner' || acesso.officeRole === 'dono'
  if (autor !== user.id && !isDono) {
    return Response.json({ error: 'Só o autor (ou o sócio fundador) pode editar.' }, { status: 403 })
  }

  const body = (await req.json()) as {
    nome?: string
    visibilidade?: VisibilidadeModeloPessoal
    status?: 'rascunho' | 'aprovado' | 'arquivado'
    variaveis?: unknown
    revisao_visual_confirmada?: boolean
    conteudo?: string
    preview_clone?: string
    regras_secoes?: unknown
    beneficio?: string | null
  }

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (body.nome?.trim()) {
    patch.nome = body.nome.trim()
    patch.titulo = body.nome.trim()
  }
  if (body.visibilidade === 'privado' || body.visibilidade === 'escritorio') {
    if (body.visibilidade === 'escritorio' && !acesso.officeId) {
      return Response.json({ error: 'Sem escritório para liberar o modelo.' }, { status: 400 })
    }
    patch.visibilidade = body.visibilidade
    patch.compartilhado = body.visibilidade === 'escritorio'
    patch.office_id = acesso.officeId
  }
  if (body.status) patch.status = body.status
  if (body.variaveis) patch.variaveis = body.variaveis
  if (typeof body.revisao_visual_confirmada === 'boolean') {
    patch.revisao_visual_confirmada = body.revisao_visual_confirmada
  }
  if (typeof body.conteudo === 'string') {
    patch.conteudo = body.conteudo
    if (body.preview_clone == null) patch.preview_clone = body.conteudo
  }
  if (typeof body.preview_clone === 'string') patch.preview_clone = body.preview_clone
  if (body.regras_secoes !== undefined) patch.regras_secoes = body.regras_secoes
  if (body.beneficio !== undefined) patch.beneficio = body.beneficio

  const { data, error } = await supabase
    .from('modelos_pessoais')
    .update(asDbPatch<'modelos_pessoais'>(patch as Record<string, unknown>) as never)
    .eq('id', id)
    .select('*')
    .single()
  if (error) return Response.json({ error: error.message }, { status: 500 })
  return Response.json({
    modelo: normalizeModeloPessoal(data as Record<string, unknown>, acesso.nome),
  })
}

export async function DELETE(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const { id } = await ctx.params
  const { sessao, acesso } = contexto
  const { supabase, user } = sessao

  const { data: atual, error: errGet } = await supabase
    .from('modelos_pessoais')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  if (errGet || !atual) {
    return Response.json({ error: errGet?.message || 'Não encontrado' }, { status: 404 })
  }

  const autor = String(atual.autor_id || atual.lawyer_id)
  const isDono = acesso.officeRole === 'owner' || acesso.officeRole === 'dono'
  if (autor !== user.id && !isDono) {
    return Response.json({ error: 'Só o autor (ou o sócio fundador) pode excluir.' }, { status: 403 })
  }

  // Melhor esforço: remove arquivos do storage
  const paths = [atual.arquivo_original_path, atual.arquivo_template_path].filter(
    Boolean,
  ) as string[]
  if (paths.length) {
    await supabase.storage.from(BUCKET_MODELOS_PESSOAIS).remove(paths)
  }

  const { error } = await supabase.from('modelos_pessoais').delete().eq('id', id)
  if (error) return Response.json({ error: error.message }, { status: 500 })
  return Response.json({ ok: true })
}
