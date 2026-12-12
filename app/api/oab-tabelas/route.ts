import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { requireSuperAdmin } from '@/lib/auth/super-admin'
import { parseItensJson, rowParaOabTabela, UFS_BRASIL } from '@/lib/contratos/oab-tabelas'
import { supabaseAdmin } from '@/lib/supabase/admin'
import type { Database } from '@/lib/supabase/database.types'
import type { Json } from '@/lib/supabase/database.types'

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

/** GET ?uf=XX — tabela cacheada; sem uf lista todas. */
export async function GET(req: NextRequest) {
  const supabase = await supabaseFromCookies()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const uf = (req.nextUrl.searchParams.get('uf') || '').toUpperCase().trim()

  try {
    if (uf) {
      if (!UFS_BRASIL.includes(uf as (typeof UFS_BRASIL)[number])) {
        return NextResponse.json({ error: 'UF inválida' }, { status: 400 })
      }
      const { data, error } = await supabase
        .from('oab_tabelas')
        .select('*')
        .eq('uf', uf)
        .maybeSingle()
      if (error) {
        // Tabela ainda não migrada
        return NextResponse.json({ tabela: null, aviso: error.message })
      }
      return NextResponse.json({
        tabela: data ? rowParaOabTabela(data as Record<string, unknown>) : null,
      })
    }

    const { data, error } = await supabase
      .from('oab_tabelas')
      .select('*')
      .order('uf')
    if (error) {
      return NextResponse.json({ tabelas: [], aviso: error.message })
    }
    return NextResponse.json({
      tabelas: (data || []).map((r) => rowParaOabTabela(r as Record<string, unknown>)),
    })
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'erro'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}

/** PUT — Super Admin corrige/atualiza manualmente. */
export async function PUT(req: NextRequest) {
  const supabase = await supabaseFromCookies()
  const gate = await requireSuperAdmin(supabase)
  if (!gate.ok) return gate.response

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 })
  }

  const uf = String(body.uf || '')
    .toUpperCase()
    .trim()
  if (!UFS_BRASIL.includes(uf as (typeof UFS_BRASIL)[number])) {
    return NextResponse.json({ error: 'UF inválida' }, { status: 400 })
  }

  const ano = Number(body.ano) || new Date().getFullYear()
  const itens = parseItensJson(body.itens)
  const now = new Date().toISOString()

  const row = {
    uf,
    ano,
    nome: body.nome != null ? String(body.nome) : `Tabela de Honorários OAB/${uf}`,
    itens,
    fonte_url: body.fonte_url != null ? String(body.fonte_url) : null,
    consultado_em: body.consultado_em ? String(body.consultado_em) : now,
    verificado_por: gate.user.id,
    atualizado_em: now,
    meta: ((body.meta as Record<string, unknown>) || {}) as import('@/lib/supabase/database.types').Json,
  }

  try {
    const { data, error } = await supabaseAdmin
      .from('oab_tabelas')
      .upsert(row as never, { onConflict: 'uf' })
      .select('*')
      .single()
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }
    return NextResponse.json({
      tabela: rowParaOabTabela(data as Record<string, unknown>),
    })
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'erro'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
