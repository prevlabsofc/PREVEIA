import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import type { Database } from '@/lib/supabase/database.types'
import { asDbPatch } from '@/lib/supabase/as-db-patch'
import {
  FUNCOES_CATALOGO,
  getFuncoesAtivas,
  invalidarCacheFuncoes,
} from '@/lib/personalizacao'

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

export async function GET() {
  const supabase = await client()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const { data: lawyer } = await supabase
    .from('lawyers')
    .select('id, office_id')
    .eq('id', user.id)
    .maybeSingle()

  const result = await getFuncoesAtivas(supabase, {
    userId: user.id,
    officeId: lawyer?.office_id ?? null,
  })

  return NextResponse.json({
    ok: true,
    catalogo: FUNCOES_CATALOGO,
    ...result,
  })
}

export async function PUT(req: NextRequest) {
  const supabase = await client()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const body = (await req.json().catch(() => null)) as {
    escopo?: 'office' | 'user'
    chave?: string
    ativo?: boolean
    itens?: { chave: string; ativo: boolean }[]
  } | null

  if (!body?.escopo || !['office', 'user'].includes(body.escopo)) {
    return NextResponse.json({ error: 'escopo_invalido' }, { status: 400 })
  }

  const { data: lawyer } = await supabase
    .from('lawyers')
    .select('id, office_id, office_role')
    .eq('id', user.id)
    .maybeSingle()

  if (!lawyer) {
    return NextResponse.json({ error: 'lawyer_nao_encontrado' }, { status: 404 })
  }

  const itens =
    Array.isArray(body.itens) && body.itens.length
      ? body.itens
      : body.chave != null && typeof body.ativo === 'boolean'
        ? [{ chave: body.chave, ativo: body.ativo }]
        : []

  if (!itens.length) {
    return NextResponse.json({ error: 'itens_obrigatorios' }, { status: 400 })
  }

  if (body.escopo === 'office') {
    if (!lawyer.office_id) {
      return NextResponse.json({ error: 'sem_escritorio' }, { status: 400 })
    }
    // Dono: office_role owner OU offices.owner_id
    const { data: office } = await supabase
      .from('offices')
      .select('id, owner_id')
      .eq('id', lawyer.office_id)
      .maybeSingle()
    const isDono =
      office?.owner_id === user.id || lawyer.office_role === 'owner'
    if (!isDono) {
      return NextResponse.json({ error: 'somente_dono' }, { status: 403 })
    }

    for (const item of itens) {
      const chave = String(item.chave || '').trim()
      if (!chave) continue
      const { data: existing } = await supabase
        .from('personalizacao')
        .select('id')
        .eq('escopo', 'office')
        .eq('office_id', lawyer.office_id)
        .eq('chave', chave)
        .maybeSingle()

      if (existing?.id) {
        await supabase
          .from('personalizacao')
          .update(
            asDbPatch<'personalizacao'>({
              ativo: item.ativo !== false,
              updated_at: new Date().toISOString(),
            }),
          )
          .eq('id', existing.id)
      } else {
        await supabase.from('personalizacao').insert({
          escopo: 'office',
          office_id: lawyer.office_id,
          user_id: null,
          chave,
          ativo: item.ativo !== false,
        })
      }
    }
  } else {
    for (const item of itens) {
      const chave = String(item.chave || '').trim()
      if (!chave) continue
      // User não pode religar o que o office desligou — só esconder
      if (item.ativo === true && lawyer.office_id) {
        const { data: officeRow } = await supabase
          .from('personalizacao')
          .select('ativo')
          .eq('escopo', 'office')
          .eq('office_id', lawyer.office_id)
          .eq('chave', chave)
          .maybeSingle()
        if (officeRow && officeRow.ativo === false) {
          continue
        }
      }

      const { data: existing } = await supabase
        .from('personalizacao')
        .select('id')
        .eq('escopo', 'user')
        .eq('user_id', user.id)
        .eq('chave', chave)
        .maybeSingle()

      if (existing?.id) {
        await supabase
          .from('personalizacao')
          .update(
            asDbPatch<'personalizacao'>({
              ativo: item.ativo !== false,
              updated_at: new Date().toISOString(),
            }),
          )
          .eq('id', existing.id)
      } else {
        await supabase.from('personalizacao').insert({
          escopo: 'user',
          office_id: lawyer.office_id,
          user_id: user.id,
          chave,
          ativo: item.ativo !== false,
        })
      }
    }
  }

  invalidarCacheFuncoes(user.id, lawyer.office_id)
  const result = await getFuncoesAtivas(supabase, {
    userId: user.id,
    officeId: lawyer.office_id,
  })

  return NextResponse.json({ ok: true, ...result })
}
