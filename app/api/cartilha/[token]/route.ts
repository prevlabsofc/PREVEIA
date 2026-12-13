import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { BUCKET_INSTITUCIONAL } from '@/lib/institucional/tipos'
import { rowCartilhaLink, rowConteudoInstitucional } from '@/lib/institucional/mappers'
import { urlAssinadaTemporaria } from '@/lib/armazenamento/uso'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * GET /api/cartilha/[token] — link público temporário (30 dias), sem PII.
 */
export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ token: string }> },
) {
  const { token } = await ctx.params
  if (!token || token.length < 16) {
    return NextResponse.json({ error: 'token_invalido' }, { status: 400 })
  }

  const { data: linkRow, error } = await supabaseAdmin
    .from('cartilha_links_publicos')
    .select('*')
    .eq('token', token)
    .maybeSingle()

  if (error || !linkRow) {
    return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
  }

  const link = rowCartilhaLink(linkRow as Record<string, unknown>)
  if (new Date(link.expira_em).getTime() < Date.now()) {
    return NextResponse.json({ error: 'expirado' }, { status: 410 })
  }

  const { data: contRow } = await supabaseAdmin
    .from('conteudo_institucional')
    .select('*')
    .eq('id', link.conteudo_id)
    .eq('tipo', 'cartilha')
    .eq('ativo', true)
    .maybeSingle()

  if (!contRow) {
    return NextResponse.json({ error: 'conteudo_indisponivel' }, { status: 404 })
  }

  const conteudo = rowConteudoInstitucional(contRow as Record<string, unknown>)
  let arquivoUrl: string | null = null
  if (conteudo.arquivo_path) {
    arquivoUrl = await urlAssinadaTemporaria(supabaseAdmin, {
      bucket: BUCKET_INSTITUCIONAL,
      path: conteudo.arquivo_path,
      expiresIn: 3600,
    })
  }

  return NextResponse.json({
    titulo: conteudo.titulo,
    corpo: conteudo.corpo,
    arquivoUrl,
    expira_em: link.expira_em,
  })
}
