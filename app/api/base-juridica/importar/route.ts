import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { requireSuperAdmin } from '@/lib/auth/super-admin'
import {
  parseCsvCarga,
  prepararLinha,
  type LinhaRelatorio,
  type RelatorioImportacao,
} from '@/lib/base-juridica/importar-csv'
import type { Database } from '@/lib/supabase/database.types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function supabaseFromCookies() {
  const cookieStore = await cookies()
  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll() {},
      },
    },
  )
}

/** POST — importar CSV (super admin). Body: { csv, simular? } ou text/csv (+ ?simular=1). */
export async function POST(req: NextRequest) {
  const supabase = await supabaseFromCookies()
  const gate = await requireSuperAdmin(supabase)
  if (!gate.ok) return gate.response

  let csvText = ''
  let simular =
    req.nextUrl.searchParams.get('simular') === '1' ||
    req.nextUrl.searchParams.get('dry-run') === '1' ||
    req.nextUrl.searchParams.get('dryRun') === '1'

  const ctype = req.headers.get('content-type') || ''
  if (ctype.includes('text/csv') || ctype.includes('text/plain')) {
    csvText = await req.text()
  } else {
    try {
      const body = (await req.json()) as { csv?: string; simular?: boolean; dryRun?: boolean }
      csvText = String(body.csv || '')
      if (body.simular === true || body.dryRun === true) simular = true
    } catch {
      return NextResponse.json({ error: 'CSV inválido' }, { status: 400 })
    }
  }

  const parsed = parseCsvCarga(csvText)
  if (parsed.rows.length === 0) {
    return NextResponse.json(
      {
        error:
          'CSV vazio ou sem cabeçalho. Esperado: benefício,tipo,identificador,ementa / texto curto,...',
      },
      { status: 400 },
    )
  }

  const porTipo: Record<string, number> = {}
  const porStatus: Record<string, number> = {}
  const linhas: LinhaRelatorio[] = []
  let importadas = 0
  let recusadas = 0
  let recusadasPorTipo = 0

  for (let i = 0; i < parsed.rows.length; i++) {
    const prep = prepararLinha(parsed.rows[i], i + 2)
    if (!prep.ok) {
      recusadas++
      if (prep.recusadaPorTipo) recusadasPorTipo++
      linhas.push({
        linha: prep.linha,
        resultado: 'recusada',
        identificador: prep.identificador,
        motivo: prep.motivo,
        tipo: prep.tipo,
      })
      continue
    }

    if (!simular) {
      const { data: upserted, error } = await supabase
        .from('base_juridica_itens')
        .upsert(prep.payload, { onConflict: 'identificador_norm' })
        .select('id')
        .maybeSingle()

      if (error) {
        recusadas++
        linhas.push({
          linha: prep.linha,
          resultado: 'recusada',
          identificador: prep.payload.identificador,
          motivo: error.message,
          tipo: prep.payload.tipo,
        })
        continue
      }

      if (prep.parametro) {
        const itemId = upserted?.id ?? null
        const paramPayload = {
          ...prep.parametro,
          item_id: itemId,
          sexo: null as string | null,
        }
        let existenteQuery = supabase
          .from('base_juridica_parametros')
          .select('id')
          .eq('chave', prep.parametro.chave)
          .is('sexo', null)
        if (prep.parametro.vigencia_inicio) {
          existenteQuery = existenteQuery.eq(
            'vigencia_inicio',
            prep.parametro.vigencia_inicio,
          )
        } else {
          existenteQuery = existenteQuery.is('vigencia_inicio', null)
        }
        const { data: existente } = await existenteQuery.limit(1).maybeSingle()
        if (existente?.id) {
          await supabase
            .from('base_juridica_parametros')
            .update(paramPayload)
            .eq('id', existente.id)
        } else {
          await supabase.from('base_juridica_parametros').insert(paramPayload)
        }
      }
    }

    importadas++
    porTipo[prep.payload.tipo] = (porTipo[prep.payload.tipo] || 0) + 1
    porStatus[prep.payload.status] = (porStatus[prep.payload.status] || 0) + 1
    linhas.push({
      linha: prep.linha,
      resultado: 'importada',
      identificador: prep.payload.identificador,
      tipo: prep.payload.tipo,
      status: prep.payload.status,
    })
  }

  const relatorio: RelatorioImportacao = {
    linhasLidas: parsed.rows.length,
    importadas,
    recusadas,
    recusadasPorTipo,
    colunasDescartadas: parsed.colunasDescartadas,
    porTipo,
    porStatus,
    linhas,
    simular,
    aviso: simular
      ? 'Simulação — nada foi gravado. Itens entrariam como rascunho; vigente só após revisão manual.'
      : 'Itens importados como rascunho — revisar. Vigente só após revisão manual.',
  }

  return NextResponse.json({
    ...relatorio,
    // Compat com UI antiga
    importados: importadas,
    falhas: recusadas,
    erros: linhas
      .filter((l): l is Extract<LinhaRelatorio, { resultado: 'recusada' }> => l.resultado === 'recusada')
      .map((l) => `L${l.linha} ${l.identificador || '?'}: ${l.motivo}`)
      .slice(0, 40),
  })
}
