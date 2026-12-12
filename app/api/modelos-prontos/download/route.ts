import { NextRequest, NextResponse } from 'next/server'
import { supabaseConteudoFromCookies } from '@/lib/conteudo/supabase-route'
import { montarDocxModeloComLogo } from '@/lib/conteudo/download'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** GET ?id= — baixa DOCX com logo do escritório/advogado no cabeçalho. */
export async function GET(req: NextRequest) {
  const supabase = await supabaseConteudoFromCookies()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const id = req.nextUrl.searchParams.get('id') || ''
  if (!id) {
    return NextResponse.json({ error: 'id_obrigatorio' }, { status: 400 })
  }

  const { data: me } = await supabase
    .from('lawyers')
    .select('office_id')
    .eq('id', user.id)
    .maybeSingle()

  try {
    const result = await montarDocxModeloComLogo({
      supabase,
      userId: user.id,
      officeId: me?.office_id ?? null,
      modeloId: id,
    })
    if (!result) {
      return NextResponse.json({ error: 'not_found' }, { status: 404 })
    }

    return new NextResponse(new Uint8Array(result.buffer), {
      status: 200,
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': `attachment; filename="${encodeURIComponent(result.filename)}"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'erro'
    return NextResponse.json({ error: msg }, { status: 400 })
  }
}
