import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import type { Database } from '@/lib/supabase/database.types'
import { asDbPatch } from '@/lib/supabase/as-db-patch'
import { requireAdminConteudo } from '@/lib/auth/admin-conteudo'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function client() {
  const cookieStore = await cookies()
  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: () => {},
      },
    },
  )
}

/**
 * POST: publica versão após revisão.
 * Body: { versao_id, forcar?, confirmar_erros?, alvo_path_campo? }
 */
export async function POST(req: NextRequest) {
  const supabase = await client()
  const gate = await requireAdminConteudo(supabase)
  if (!gate.ok) return gate.response

  const body = (await req.json().catch(() => null)) as {
    versao_id?: string
    forcar?: boolean
    confirmar_erros?: boolean
  } | null

  const versaoId = String(body?.versao_id || '').trim()
  if (!versaoId) {
    return NextResponse.json({ error: 'versao_id_obrigatorio' }, { status: 400 })
  }

  const { data: versao, error: vErr } = await supabase
    .from('conteudo_versoes')
    .select('*')
    .eq('id', versaoId)
    .maybeSingle()

  if (vErr || !versao) {
    return NextResponse.json({ error: 'versao_nao_encontrada' }, { status: 404 })
  }

  const { data: revisao } = await supabase
    .from('revisao_conteudo')
    .select('*')
    .eq('versao_id', versaoId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (revisao?.bloqueio_lgpd) {
    return NextResponse.json(
      { error: 'bloqueio_lgpd', message: 'Publicação bloqueada por dados pessoais (LGPD).' },
      { status: 403 },
    )
  }

  const erros = Number(revisao?.erros_abertos || 0)
  if (erros > 0 && !body?.confirmar_erros && !body?.forcar) {
    return NextResponse.json(
      {
        error: 'erros_abertos',
        message: 'Há erros abertos. Confirme publicação ou ignore com justificativa.',
        erros_abertos: erros,
      },
      { status: 409 },
    )
  }

  const agora = new Date().toISOString()
  await supabase
    .from('conteudo_versoes')
    .update(
      asDbPatch<'conteudo_versoes'>({
        status: 'publicado',
        publicado_em: agora,
        publicado_por: gate.userId,
        publicado_forcado: Boolean(body?.forcar || body?.confirmar_erros),
      }),
    )
    .eq('id', versaoId)

  // Arquiva outras publicadas do mesmo alvo
  await supabase
    .from('conteudo_versoes')
    .update(asDbPatch<'conteudo_versoes'>({ status: 'arquivado' }))
    .eq('alvo_tipo', versao.alvo_tipo)
    .eq('alvo_id', versao.alvo_id)
    .eq('status', 'publicado')
    .neq('id', versaoId)

  // Propaga path para tabela alvo (modelo pronto / institucional)
  const path = String(versao.arquivo_path || '')
  const nome = versao.arquivo_nome ? String(versao.arquivo_nome) : null
  const bytes = typeof versao.arquivo_bytes === 'number' ? versao.arquivo_bytes : null

  if (versao.alvo_tipo === 'modelo_pronto' && path) {
    await supabase
      .from('conteudo_modelos_prontos')
      .update(
        asDbPatch<'conteudo_modelos_prontos'>({
          arquivo_path: path,
          ...(nome ? { arquivo_nome: nome } : {}),
          ...(bytes != null ? { arquivo_bytes: bytes } : {}),
        }),
      )
      .eq('id', versao.alvo_id)
  }

  if (versao.alvo_tipo === 'institucional' && path) {
    await supabase
      .from('conteudo_institucional')
      .update(asDbPatch<'conteudo_institucional'>({ arquivo_path: path }))
      .eq('id', versao.alvo_id)
  }

  return NextResponse.json({
    ok: true,
    versao_id: versaoId,
    publicado_em: agora,
    publicado_por: gate.userId,
    forcado: Boolean(body?.forcar || body?.confirmar_erros),
  })
}
