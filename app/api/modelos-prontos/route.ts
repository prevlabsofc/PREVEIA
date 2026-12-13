import { NextRequest, NextResponse } from 'next/server'
import { requireAdminConteudo } from '@/lib/auth/admin-conteudo'
import { requireSuperAdmin } from '@/lib/auth/super-admin'
import { supabaseConteudoFromCookies } from '@/lib/conteudo/supabase-route'
import {
  listarModelosProntos,
  salvarAcessosModelo,
  urlAssinadaModelo,
} from '@/lib/conteudo/modelos-prontos'
import { listarAcessosModelo } from '@/lib/conteudo/modelos-prontos'
import {
  parseAcessosBody,
  parsePlanosBody,
  normalizarVisibilidade,
} from '@/lib/conteudo/visibilidade'
import { asDbPatch } from '@/lib/supabase/as-db-patch'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** GET — lista modelos visíveis (ou todos se admin=1 e admin_conteudo/super). */
export async function GET(req: NextRequest) {
  const supabase = await supabaseConteudoFromCookies()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const adminFlag = req.nextUrl.searchParams.get('admin') === '1'
  let admin = false
  if (adminFlag) {
    const gate = await requireAdminConteudo(supabase)
    if (!gate.ok) return gate.response
    admin = true
  }

  const q = req.nextUrl.searchParams.get('q') || undefined
  const categoria = req.nextUrl.searchParams.get('categoria') || undefined
  const beneficio = req.nextUrl.searchParams.get('beneficio') || undefined
  const id = req.nextUrl.searchParams.get('id') || undefined

  try {
    if (id) {
      const { data, error } = await supabase
        .from('conteudo_modelos_prontos')
        .select('*')
        .eq('id', id)
        .maybeSingle()
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 })
      }
      if (!data) {
        return NextResponse.json({ error: 'not_found' }, { status: 404 })
      }
      const { rowModeloPronto } = await import('@/lib/conteudo/mappers')
      const modelo = rowModeloPronto(data as Record<string, unknown>)
      const signedUrl = await urlAssinadaModelo(supabase, modelo)
      const acessos = admin ? await listarAcessosModelo(supabase, id) : []
      return NextResponse.json({ modelo, signedUrl, acessos })
    }

    const modelos = await listarModelosProntos(
      supabase,
      { q, categoria, beneficio },
      { admin },
    )
    return NextResponse.json({ modelos })
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'erro'
    return NextResponse.json({ error: msg, modelos: [] }, { status: 400 })
  }
}

/** POST — cria modelo (admin_conteudo ou super admin). */
export async function POST(req: NextRequest) {
  const supabase = await supabaseConteudoFromCookies()
  const gate = await requireAdminConteudo(supabase)
  if (!gate.ok) return gate.response

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
  const vis = normalizarVisibilidade({
    vis_publico: body.vis_publico === true,
    vis_liberado: body.vis_liberado === true,
    vis_pessoas: body.vis_pessoas === true,
    planos_liberados: parsePlanosBody(body.planos_liberados),
  })

  const payload = {
    titulo: String(body.titulo || '').trim(),
    categoria: String(body.categoria || 'geral').trim() || 'geral',
    beneficio: String(body.beneficio || '').trim(),
    descricao: String(body.descricao || '').trim(),
    revisado_em: body.revisado_em ? String(body.revisado_em) : null,
    publicado: body.publicado === true,
    ordem: typeof body.ordem === 'number' ? body.ordem : 0,
    created_by: gate.userId,
    ...vis,
  }

  if (!payload.titulo) {
    return NextResponse.json({ error: 'titulo_obrigatorio' }, { status: 400 })
  }

  const { data, error } = await supabase
    .from('conteudo_modelos_prontos')
    .insert(asDbPatch<'conteudo_modelos_prontos'>(payload))
    .select('*')
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }

  const id = String((data as Record<string, unknown>).id)
  const acessos = parseAcessosBody(body.acessos)
  if (acessos.length) {
    await salvarAcessosModelo(supabase, id, acessos)
  }

  const { rowModeloPronto } = await import('@/lib/conteudo/mappers')
  return NextResponse.json({
    modelo: rowModeloPronto(data as Record<string, unknown>),
  })
}

/** PATCH — atualiza modelo (admin_conteudo ou super admin). */
export async function PATCH(req: NextRequest) {
  const supabase = await supabaseConteudoFromCookies()
  const gate = await requireAdminConteudo(supabase)
  if (!gate.ok) return gate.response

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
  const id = String(body.id || '').trim()
  if (!id) {
    return NextResponse.json({ error: 'id_obrigatorio' }, { status: 400 })
  }

  const patch: Record<string, unknown> = {}
  for (const key of [
    'titulo',
    'categoria',
    'beneficio',
    'descricao',
    'revisado_em',
    'publicado',
    'ordem',
    'arquivo_path',
    'arquivo_nome',
    'arquivo_bytes',
    'vis_publico',
    'vis_liberado',
    'vis_pessoas',
  ] as const) {
    if (key in body) patch[key] = body[key]
  }
  if ('planos_liberados' in body) {
    patch.planos_liberados = parsePlanosBody(body.planos_liberados)
  }

  const { data, error } = await supabase
    .from('conteudo_modelos_prontos')
    .update(asDbPatch<'conteudo_modelos_prontos'>(patch))
    .eq('id', id)
    .select('*')
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }

  if ('acessos' in body) {
    await salvarAcessosModelo(supabase, id, parseAcessosBody(body.acessos))
  }

  const { rowModeloPronto } = await import('@/lib/conteudo/mappers')
  return NextResponse.json({
    modelo: rowModeloPronto(data as Record<string, unknown>),
  })
}

/** DELETE — remove modelo (super admin). */
export async function DELETE(req: NextRequest) {
  const supabase = await supabaseConteudoFromCookies()
  const gate = await requireSuperAdmin(supabase)
  if (!gate.ok) return gate.response

  const id = req.nextUrl.searchParams.get('id') || ''
  if (!id) {
    return NextResponse.json({ error: 'id_obrigatorio' }, { status: 400 })
  }

  const { error } = await supabase
    .from('conteudo_modelos_prontos')
    .delete()
    .eq('id', id)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }
  return NextResponse.json({ ok: true })
}
