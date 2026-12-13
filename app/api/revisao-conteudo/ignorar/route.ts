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

/** POST: ignora ponto com justificativa. */
export async function POST(req: NextRequest) {
  const supabase = await client()
  const gate = await requireAdminConteudo(supabase)
  if (!gate.ok) return gate.response

  const body = (await req.json().catch(() => null)) as {
    revisao_id?: string
    ponto_id?: string
    justificativa?: string
  } | null

  const revisaoId = String(body?.revisao_id || '').trim()
  const pontoId = String(body?.ponto_id || '').trim()
  const justificativa = String(body?.justificativa || '').trim()

  if (!revisaoId || !pontoId || justificativa.length < 3) {
    return NextResponse.json(
      { error: 'revisao_ponto_justificativa_obrigatorios' },
      { status: 400 },
    )
  }

  const { error } = await supabase.from('revisao_conteudo_ignorados').upsert(
    {
      revisao_id: revisaoId,
      ponto_id: pontoId,
      justificativa,
      ignorado_por: gate.userId,
    } as never,
    { onConflict: 'revisao_id,ponto_id' },
  )

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }

  // Recalcula erros_abertos
  const { data: revisao } = await supabase
    .from('revisao_conteudo')
    .select('pontos, erros_abertos')
    .eq('id', revisaoId)
    .maybeSingle()

  const { data: ignorados } = await supabase
    .from('revisao_conteudo_ignorados')
    .select('ponto_id')
    .eq('revisao_id', revisaoId)

  const ign = new Set((ignorados || []).map((i) => String((i as { ponto_id: string }).ponto_id)))
  const pontos = Array.isArray(revisao?.pontos) ? (revisao!.pontos as Array<{ id?: string; gravidade?: string }>) : []
  const errosAbertos = pontos.filter(
    (p) => p.gravidade === 'erro' && p.id && !ign.has(p.id),
  ).length

  await supabase
    .from('revisao_conteudo')
    .update(asDbPatch<'revisao_conteudo'>({ erros_abertos: errosAbertos }))
    .eq('id', revisaoId)

  return NextResponse.json({ ok: true, erros_abertos: errosAbertos })
}
