import { NextRequest, NextResponse } from 'next/server'
import { requireAdminConteudo } from '@/lib/auth/admin-conteudo'
import { supabaseConteudoFromCookies } from '@/lib/conteudo/supabase-route'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * POST { id } ou { familia: 'generico' } — admin_conteudo/super aprova e publica.
 * Botão "Aprovar e publicar" no ADM.
 */
export async function POST(req: NextRequest) {
  const supabase = await supabaseConteudoFromCookies()
  const gate = await requireAdminConteudo(supabase)
  if (!gate.ok) return gate.response

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
  const id = String(body.id || '').trim()
  const familia = String(body.familia || '').trim()

  const patch = {
    publicado: true,
    revisado_em: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }

  if (id) {
    const { error } = await supabase
      .from('conteudo_modelos_prontos')
      .update(patch)
      .eq('id', id)
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    return NextResponse.json({ ok: true, id })
  }

  if (familia === 'generico') {
    const { data, error } = await supabase
      .from('conteudo_modelos_prontos')
      .update(patch)
      .eq('familia', 'generico')
      .select('id')
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    return NextResponse.json({
      ok: true,
      ids: (data || []).map((r) => String((r as { id: string }).id)),
    })
  }

  return NextResponse.json(
    { error: 'informe_id_ou_familia_generico' },
    { status: 400 },
  )
}
