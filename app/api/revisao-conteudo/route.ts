import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import type { Database, Json } from '@/lib/supabase/database.types'
import { asDbPatch } from '@/lib/supabase/as-db-patch'
import { requireAdminConteudo } from '@/lib/auth/admin-conteudo'
import {
  carregarBaseJuridicaVerificada,
  executarRevisaoConteudo,
} from '@/lib/revisao-conteudo'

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

/** POST: roda revisão em texto (rascunho). Body: { texto, versao_id?, campos?, so_codigo? } */
export async function POST(req: NextRequest) {
  const supabase = await client()
  const gate = await requireAdminConteudo(supabase)
  if (!gate.ok) return gate.response

  const body = (await req.json().catch(() => null)) as {
    texto?: string
    versao_id?: string
    campos?: string[]
    so_codigo?: boolean
  } | null

  const texto = String(body?.texto || '')
  if (!texto.trim()) {
    return NextResponse.json({ error: 'texto_obrigatorio' }, { status: 400 })
  }

  const { data: lawyer } = await supabase
    .from('lawyers')
    .select('office_id')
    .eq('id', gate.userId)
    .maybeSingle()

  let cacheIa: { hash: string; pontos: never[] } | null = null
  if (body?.versao_id) {
    const { data: prev } = await supabase
      .from('revisao_conteudo')
      .select('ia_cache, hash_texto')
      .eq('versao_id', body.versao_id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (prev?.ia_cache && typeof prev.ia_cache === 'object') {
      cacheIa = prev.ia_cache as { hash: string; pontos: never[] }
    }
  }

  const base = await carregarBaseJuridicaVerificada(supabase)
  const resultado = await executarRevisaoConteudo({
    texto,
    camposConhecidos: body?.campos,
    baseJuridicaVerificada: base,
    cacheIa: cacheIa as never,
    userId: gate.userId,
    officeId: lawyer?.office_id,
    soCodigo: body?.so_codigo === true,
  })

  let revisaoId: string | null = null
  if (body?.versao_id) {
    const { data: inserted } = await supabase
      .from('revisao_conteudo')
      .insert({
        versao_id: body.versao_id,
        status: 'pronta',
        hash_texto: resultado.hash || null,
        pontos: resultado.pontos as unknown as Json,
        resumo: {
          erros: resultado.errosAbertos,
          atencoes: resultado.atencoes,
          sugestoes: resultado.sugestoes,
        } as Json,
        ia_cache: (resultado.iaCache || null) as unknown as Json,
        erros_abertos: resultado.errosAbertos,
        atencoes: resultado.atencoes,
        sugestoes: resultado.sugestoes,
        bloqueio_lgpd: resultado.bloqueioLgpd,
        criado_por: gate.userId,
      } as never)
      .select('id')
      .single()
    revisaoId = inserted?.id ?? null

    await supabase
      .from('conteudo_versoes')
      .update(
        asDbPatch<'conteudo_versoes'>({ status: 'em_revisao' }),
      )
      .eq('id', body.versao_id)
  }

  return NextResponse.json({
    ok: true,
    revisao_id: revisaoId,
    relatorio: {
      pontos: resultado.pontos,
      errosAbertos: resultado.errosAbertos,
      atencoes: resultado.atencoes,
      sugestoes: resultado.sugestoes,
      bloqueioLgpd: resultado.bloqueioLgpd,
    },
  })
}
