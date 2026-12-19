import { NextRequest, NextResponse } from 'next/server'
import { supabaseConteudoFromCookies } from '@/lib/conteudo/supabase-route'
import { criarDocumentoPreenchido } from '@/lib/modelos/gerar-kit-server'
import { mensagemErroModeloDocx } from '@/lib/editor/docx-io'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** POST { id, clientId, beneficio?, permitirVazios? } — preenche template e abre no editor. Sem cota IA. */
export async function POST(req: NextRequest) {
  const supabase = await supabaseConteudoFromCookies()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
  const id = String(body.id || body.modeloId || '').trim()
  const clientId = String(body.clientId || body.cliente_id || '').trim()
  if (!id || !clientId) {
    return NextResponse.json(
      { error: 'id_e_cliente_obrigatorios' },
      { status: 400 },
    )
  }

  const { data: me } = await supabase
    .from('lawyers')
    .select('office_id')
    .eq('id', user.id)
    .maybeSingle()

  try {
    const result = await criarDocumentoPreenchido({
      supabase,
      userId: user.id,
      officeId: me?.office_id ?? null,
      modeloId: id,
      clientId,
      beneficio: body.beneficio ? String(body.beneficio) : undefined,
      permitirVazios: body.permitirVazios !== false,
    })
    return NextResponse.json({
      documentId: result.documentId,
      editorUrl: `/editor?id=${encodeURIComponent(result.documentId)}`,
      titulo: result.titulo,
      faltando: result.faltando,
    })
  } catch (e) {
    return NextResponse.json(
      { error: mensagemErroModeloDocx(e), code: 'modelo_docx' },
      { status: 400 },
    )
  }
}
