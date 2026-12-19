import { NextRequest, NextResponse } from 'next/server'
import { supabaseConteudoFromCookies } from '@/lib/conteudo/supabase-route'
import { abrirModeloNoEditor } from '@/lib/conteudo/download'
import { mensagemErroModeloDocx } from '@/lib/editor/docx-io'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** POST { id } — cria documento no editor a partir do modelo pronto. */
export async function POST(req: NextRequest) {
  const supabase = await supabaseConteudoFromCookies()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
  const id = String(body.id || '').trim()
  if (!id) {
    return NextResponse.json({ error: 'id_obrigatorio' }, { status: 400 })
  }

  const { data: me } = await supabase
    .from('lawyers')
    .select('office_id')
    .eq('id', user.id)
    .maybeSingle()

  try {
    const result = await abrirModeloNoEditor({
      supabase,
      userId: user.id,
      officeId: me?.office_id ?? null,
      modeloId: id,
    })
    if (!result) {
      return NextResponse.json(
        {
          error:
            'O arquivo deste modelo não foi encontrado. Envie o modelo novamente.',
          code: 'arquivo_nao_encontrado',
        },
        { status: 404 },
      )
    }
    return NextResponse.json({
      documentId: result.documentId,
      editorUrl: `/editor?id=${encodeURIComponent(result.documentId)}`,
    })
  } catch (e) {
    return NextResponse.json(
      { error: mensagemErroModeloDocx(e), code: 'modelo_docx' },
      { status: 400 },
    )
  }
}
