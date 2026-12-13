import { NextRequest, NextResponse } from 'next/server'
import { requireAdminConteudo } from '@/lib/auth/admin-conteudo'
import { requireSuperAdmin } from '@/lib/auth/super-admin'
import { supabaseConteudoFromCookies } from '@/lib/conteudo/supabase-route'
import {
  listarCursoCompleto,
  listarMateriaisAula,
  listarProgressoUsuario,
  marcarAulaConcluida,
  obterAula,
  obterModulo,
  reordenarItens,
  urlAssinadaCurso,
} from '@/lib/conteudo/curso'
import { salvarAcessosRecurso } from '@/lib/conteudo/modelos-prontos'
import { listarAcessosRecurso } from '@/lib/conteudo/curso'
import {
  normalizarVisibilidade,
  parseAcessosBody,
  parsePlanosBody,
} from '@/lib/conteudo/visibilidade'
import { asDbPatch } from '@/lib/supabase/as-db-patch'
import { rowCursoAula, rowCursoModulo } from '@/lib/conteudo/mappers'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** GET — curso completo + progresso do usuário. */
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

  const aulaId = req.nextUrl.searchParams.get('aula_id')
  const moduloId = req.nextUrl.searchParams.get('modulo_id')

  try {
    if (aulaId) {
      const aula = await obterAula(supabase, aulaId)
      if (!aula) {
        return NextResponse.json({ error: 'not_found' }, { status: 404 })
      }
      const materiais = await listarMateriaisAula(supabase, aulaId)
      const videoSigned = aula.video_path
        ? await urlAssinadaCurso(supabase, aula.video_path)
        : null
      const materiaisComUrl = await Promise.all(
        materiais.map(async (m) => ({
          ...m,
          signedUrl: await urlAssinadaCurso(supabase, m.arquivo_path),
        })),
      )
      const acessos =
        admin ? await listarAcessosRecurso(supabase, 'aula', aulaId) : []
      return NextResponse.json({
        aula,
        materiais: materiaisComUrl,
        videoSignedUrl: videoSigned || aula.video_url,
        acessos,
      })
    }

    if (moduloId) {
      const modulo = await obterModulo(supabase, moduloId)
      if (!modulo) {
        return NextResponse.json({ error: 'not_found' }, { status: 404 })
      }
      const acessos =
        admin ? await listarAcessosRecurso(supabase, 'modulo', moduloId) : []
      return NextResponse.json({ modulo, acessos })
    }

    const modulos = await listarCursoCompleto(supabase, { admin })
    const progresso = await listarProgressoUsuario(supabase, user.id)
    const concluidas = progresso.map((p) => p.aula_id)
    return NextResponse.json({ modulos, concluidas })
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'erro'
    return NextResponse.json({ error: msg }, { status: 400 })
  }
}

/** POST — criar módulo/aula, marcar progresso, reordenar. */
export async function POST(req: NextRequest) {
  const supabase = await supabaseConteudoFromCookies()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
  const acao = String(body.acao || '').trim()

  if (acao === 'marcar_concluida') {
    const aulaId = String(body.aula_id || '').trim()
    const concluida = body.concluida !== false
    if (!aulaId) {
      return NextResponse.json({ error: 'aula_id_obrigatorio' }, { status: 400 })
    }
    try {
      await marcarAulaConcluida(supabase, user.id, aulaId, concluida)
      return NextResponse.json({ ok: true })
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'erro'
      return NextResponse.json({ error: msg }, { status: 400 })
    }
  }

  const gate = await requireAdminConteudo(supabase)
  if (!gate.ok) return gate.response

  if (acao === 'reordenar') {
    const tabela = String(body.tabela || '')
    const ids = Array.isArray(body.ids)
      ? body.ids.map((x) => String(x))
      : []
    if (
      tabela !== 'conteudo_curso_modulos' &&
      tabela !== 'conteudo_curso_aulas' &&
      tabela !== 'conteudo_modelos_prontos'
    ) {
      return NextResponse.json({ error: 'tabela_invalida' }, { status: 400 })
    }
    try {
      await reordenarItens(supabase, tabela, ids)
      return NextResponse.json({ ok: true })
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'erro'
      return NextResponse.json({ error: msg }, { status: 400 })
    }
  }

  if (acao === 'criar_modulo') {
    const vis = normalizarVisibilidade({
      vis_publico: body.vis_publico === true,
      vis_liberado: body.vis_liberado === true,
      vis_pessoas: body.vis_pessoas === true,
      planos_liberados: parsePlanosBody(body.planos_liberados),
    })
    const payload = {
      titulo: String(body.titulo || '').trim(),
      descricao: String(body.descricao || '').trim(),
      ordem: typeof body.ordem === 'number' ? body.ordem : 0,
      publicado: body.publicado === true,
      created_by: gate.userId,
      ...vis,
    }
    if (!payload.titulo) {
      return NextResponse.json({ error: 'titulo_obrigatorio' }, { status: 400 })
    }
    const { data, error } = await supabase
      .from('conteudo_curso_modulos')
      .insert(asDbPatch<'conteudo_curso_modulos'>(payload))
      .select('*')
      .single()
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    const id = String((data as Record<string, unknown>).id)
    if ('acessos' in body) {
      await salvarAcessosRecurso(
        supabase,
        'modulo',
        id,
        parseAcessosBody(body.acessos),
      )
    }
    return NextResponse.json({
      modulo: rowCursoModulo(data as Record<string, unknown>),
    })
  }

  if (acao === 'criar_aula') {
    const moduloId = String(body.modulo_id || '').trim()
    if (!moduloId) {
      return NextResponse.json(
        { error: 'modulo_id_obrigatorio' },
        { status: 400 },
      )
    }
    const vis = normalizarVisibilidade({
      vis_publico: body.vis_publico === true,
      vis_liberado: body.vis_liberado === true,
      vis_pessoas: body.vis_pessoas === true,
      planos_liberados: parsePlanosBody(body.planos_liberados),
    })
    const payload = {
      modulo_id: moduloId,
      titulo: String(body.titulo || '').trim(),
      descricao: String(body.descricao || '').trim(),
      ordem: typeof body.ordem === 'number' ? body.ordem : 0,
      publicado: body.publicado === true,
      video_url: body.video_url ? String(body.video_url) : null,
      herdar_visibilidade: body.herdar_visibilidade !== false,
      created_by: gate.userId,
      ...vis,
    }
    if (!payload.titulo) {
      return NextResponse.json({ error: 'titulo_obrigatorio' }, { status: 400 })
    }
    const { data, error } = await supabase
      .from('conteudo_curso_aulas')
      .insert(asDbPatch<'conteudo_curso_aulas'>(payload))
      .select('*')
      .single()
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    const id = String((data as Record<string, unknown>).id)
    if ('acessos' in body) {
      await salvarAcessosRecurso(
        supabase,
        'aula',
        id,
        parseAcessosBody(body.acessos),
      )
    }
    return NextResponse.json({
      aula: rowCursoAula(data as Record<string, unknown>),
    })
  }

  return NextResponse.json({ error: 'acao_invalida' }, { status: 400 })
}

/** PATCH — atualiza módulo/aula. */
export async function PATCH(req: NextRequest) {
  const supabase = await supabaseConteudoFromCookies()
  const gate = await requireAdminConteudo(supabase)
  if (!gate.ok) return gate.response

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
  const tipo = String(body.tipo || '').trim()
  const id = String(body.id || '').trim()
  if (!id || (tipo !== 'modulo' && tipo !== 'aula')) {
    return NextResponse.json({ error: 'tipo_id_obrigatorios' }, { status: 400 })
  }

  const patch: Record<string, unknown> = {}
  const keys =
    tipo === 'modulo'
      ? ([
          'titulo',
          'descricao',
          'ordem',
          'publicado',
          'vis_publico',
          'vis_liberado',
          'vis_pessoas',
        ] as const)
      : ([
          'titulo',
          'descricao',
          'ordem',
          'publicado',
          'video_url',
          'video_path',
          'herdar_visibilidade',
          'vis_publico',
          'vis_liberado',
          'vis_pessoas',
          'modulo_id',
        ] as const)

  for (const key of keys) {
    if (key in body) patch[key] = body[key]
  }
  if ('planos_liberados' in body) {
    patch.planos_liberados = parsePlanosBody(body.planos_liberados)
  }

  const tabela =
    tipo === 'modulo' ? 'conteudo_curso_modulos' : 'conteudo_curso_aulas'

  const { data, error } = await supabase
    .from(tabela)
    .update(asDbPatch(patch))
    .eq('id', id)
    .select('*')
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }

  if ('acessos' in body) {
    await salvarAcessosRecurso(
      supabase,
      tipo,
      id,
      parseAcessosBody(body.acessos),
    )
  }

  if (tipo === 'modulo') {
    return NextResponse.json({
      modulo: rowCursoModulo(data as Record<string, unknown>),
    })
  }
  return NextResponse.json({
    aula: rowCursoAula(data as Record<string, unknown>),
  })
}

/** DELETE — remove módulo ou aula. */
export async function DELETE(req: NextRequest) {
  const supabase = await supabaseConteudoFromCookies()
  const gate = await requireSuperAdmin(supabase)
  if (!gate.ok) return gate.response

  const tipo = req.nextUrl.searchParams.get('tipo') || ''
  const id = req.nextUrl.searchParams.get('id') || ''
  if (!id || (tipo !== 'modulo' && tipo !== 'aula' && tipo !== 'material')) {
    return NextResponse.json({ error: 'tipo_id_obrigatorios' }, { status: 400 })
  }

  const tabela =
    tipo === 'modulo'
      ? 'conteudo_curso_modulos'
      : tipo === 'aula'
        ? 'conteudo_curso_aulas'
        : 'conteudo_curso_materiais'

  const { error } = await supabase.from(tabela).delete().eq('id', id)
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }
  return NextResponse.json({ ok: true })
}
