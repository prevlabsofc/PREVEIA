import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { requireSuperAdmin } from '@/lib/auth/super-admin'
import { chaveIdentificador } from '@/lib/base-juridica/normalizar'
import {
  STATUS_BASE_JURIDICA,
  TIPOS_BASE_JURIDICA,
} from '@/lib/base-juridica/types'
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

/**
 * CSV esperado (cabeçalho):
 * tipo,identificador,ementa,fonte_url,vigencia_inicio,vigencia_fim,status,observacoes
 * Status default: rascunho. Não marca como vigente automaticamente.
 */
function parseCsv(text: string): Record<string, string>[] {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  if (lines.length < 2) return []

  const headers = splitCsvLine(lines[0]).map((h) => h.trim().toLowerCase())
  const rows: Record<string, string>[] = []
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i])
    const row: Record<string, string> = {}
    headers.forEach((h, idx) => {
      row[h] = (cols[idx] || '').trim()
    })
    rows.push(row)
  }
  return rows
}

function splitCsvLine(line: string): string[] {
  const out: string[] = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
      continue
    }
    if (ch === ',' && !inQuotes) {
      out.push(cur)
      cur = ''
      continue
    }
    cur += ch
  }
  out.push(cur)
  return out
}

/** POST — importar CSV (super admin). Body: { csv: string } ou text/csv. */
export async function POST(req: NextRequest) {
  const supabase = await supabaseFromCookies()
  const gate = await requireSuperAdmin(supabase)
  if (!gate.ok) return gate.response

  let csvText = ''
  const ctype = req.headers.get('content-type') || ''
  if (ctype.includes('text/csv') || ctype.includes('text/plain')) {
    csvText = await req.text()
  } else {
    try {
      const body = (await req.json()) as { csv?: string }
      csvText = String(body.csv || '')
    } catch {
      return NextResponse.json({ error: 'CSV inválido' }, { status: 400 })
    }
  }

  const rows = parseCsv(csvText)
  if (rows.length === 0) {
    return NextResponse.json(
      { error: 'CSV vazio ou sem cabeçalho. Use: tipo,identificador,ementa,...' },
      { status: 400 },
    )
  }

  let ok = 0
  let falhas = 0
  const erros: string[] = []

  for (const row of rows) {
    const tipo = String(row.tipo || '').trim()
    const identificador = String(row.identificador || '').trim()
    if (!(TIPOS_BASE_JURIDICA as string[]).includes(tipo)) {
      falhas++
      erros.push(`tipo inválido: ${tipo || '(vazio)'}`)
      continue
    }
    if (!identificador) {
      falhas++
      erros.push('identificador vazio')
      continue
    }
    let status = String(row.status || 'rascunho').trim() || 'rascunho'
    if (!(STATUS_BASE_JURIDICA as string[]).includes(status)) {
      status = 'rascunho'
    }
    // Importação em massa nunca sobe direto para vigente sem revisão humana.
    if (status === 'vigente') status = 'rascunho'

    const payload = {
      tipo,
      identificador,
      identificador_norm: chaveIdentificador(identificador),
      ementa: row.ementa || null,
      fonte_url: row.fonte_url || null,
      vigencia_inicio: row.vigencia_inicio || null,
      vigencia_fim: row.vigencia_fim || null,
      status,
      observacoes:
        row.observacoes ||
        (status === 'rascunho' ? 'rascunho — revisar (import CSV)' : null),
    }

    const { error } = await supabase.from('base_juridica_itens').upsert(payload, {
      onConflict: 'identificador_norm',
    })
    if (error) {
      falhas++
      erros.push(`${identificador}: ${error.message}`)
    } else {
      ok++
    }
  }

  return NextResponse.json({
    importados: ok,
    falhas,
    erros: erros.slice(0, 20),
    aviso:
      'Itens importados como rascunho — revisar. Vigente só após revisão manual.',
  })
}
