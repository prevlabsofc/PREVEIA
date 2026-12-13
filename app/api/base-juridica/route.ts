import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { requireSuperAdmin } from '@/lib/auth/super-admin'
import { chaveIdentificador } from '@/lib/base-juridica/normalizar'
import {
  rowParaItem,
  STATUS_BASE_JURIDICA,
  TIPOS_BASE_JURIDICA,
  type StatusBaseJuridica,
  type TipoBaseJuridica,
} from '@/lib/base-juridica/types'
import type { Database } from '@/lib/supabase/database.types'
import { asDbPatch } from '@/lib/supabase/as-db-patch'
import { invalidarGatePorMudanca } from '@/lib/admin/qa-gate'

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

/** GET — lista/busca (autenticado). ?q=&status=&tipo=&alertas=1 */
export async function GET(req: NextRequest) {
  const supabase = await supabaseFromCookies()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const q = (req.nextUrl.searchParams.get('q') || '').trim()
  const status = (req.nextUrl.searchParams.get('status') || '').trim()
  const tipo = (req.nextUrl.searchParams.get('tipo') || '').trim()
  const alertas = req.nextUrl.searchParams.get('alertas') === '1'
  const id = (req.nextUrl.searchParams.get('id') || '').trim()

  try {
    if (id) {
      const { data, error } = await supabase
        .from('base_juridica_itens')
        .select('*')
        .eq('id', id)
        .maybeSingle()
      if (error) {
        return NextResponse.json({ item: null, aviso: error.message })
      }
      return NextResponse.json({
        item: data ? rowParaItem(data as Record<string, unknown>) : null,
      })
    }

    let query = supabase
      .from('base_juridica_itens')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(300)

    if (status) query = query.eq('status', status)
    if (tipo) query = query.eq('tipo', tipo)
    if (q) {
      const { montarOr, escapePostgrestOrIlike } = await import(
        '@/lib/seguranca/postgrest-escape'
      )
      const like = `%${q.replace(/%/g, '').replace(/,/g, ' ')}%`
      query = query.or(
        montarOr(
          escapePostgrestOrIlike('identificador', like),
          escapePostgrestOrIlike('ementa', like),
        ),
      )
    }

    const { data, error } = await query
    if (error) {
      return NextResponse.json({ itens: [], aviso: error.message })
    }

    const itens = (data || []).map((r) => rowParaItem(r as Record<string, unknown>))

    if (alertas) {
      const agora = Date.now()
      const limiar = 30 * 24 * 60 * 60 * 1000
      const alertados = itens.filter((it) => {
        if (it.vigencia_fim) {
          const fim = new Date(it.vigencia_fim + 'T23:59:59').getTime()
          if (fim < agora) return true
        }
        const ref = it.revisado_em || it.updated_at || it.created_at
        if (!ref) return true
        return agora - new Date(ref).getTime() > limiar
      })
      return NextResponse.json({ itens: alertados, total: alertados.length })
    }

    return NextResponse.json({ itens, total: itens.length })
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'erro'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}

type BodyItem = {
  id?: string
  tipo?: string
  identificador?: string
  ementa?: string | null
  fonte_url?: string | null
  vigencia_inicio?: string | null
  vigencia_fim?: string | null
  status?: string
  observacoes?: string | null
  marcar_revisado?: boolean
}

function validarTipo(t: string): t is TipoBaseJuridica {
  return (TIPOS_BASE_JURIDICA as string[]).includes(t)
}

function validarStatus(s: string): s is StatusBaseJuridica {
  return (STATUS_BASE_JURIDICA as string[]).includes(s)
}

/** POST — criar item (super admin). */
export async function POST(req: NextRequest) {
  const supabase = await supabaseFromCookies()
  const gate = await requireSuperAdmin(supabase)
  if (!gate.ok) return gate.response

  let body: BodyItem
  try {
    body = (await req.json()) as BodyItem
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 })
  }

  const tipo = String(body.tipo || '').trim()
  const identificador = String(body.identificador || '').trim()
  if (!validarTipo(tipo)) {
    return NextResponse.json({ error: 'tipo inválido' }, { status: 400 })
  }
  if (!identificador) {
    return NextResponse.json({ error: 'identificador obrigatório' }, { status: 400 })
  }

  const status = String(body.status || 'rascunho')
  if (!validarStatus(status)) {
    return NextResponse.json({ error: 'status inválido' }, { status: 400 })
  }

  const now = new Date().toISOString()
  const row = {
    tipo,
    identificador,
    identificador_norm: chaveIdentificador(identificador),
    ementa: body.ementa != null ? String(body.ementa) : null,
    fonte_url: body.fonte_url != null ? String(body.fonte_url) : null,
    vigencia_inicio: body.vigencia_inicio || null,
    vigencia_fim: body.vigencia_fim || null,
    status,
    observacoes: body.observacoes != null ? String(body.observacoes) : null,
    revisado_em: body.marcar_revisado ? now : null,
    revisado_por: body.marcar_revisado ? gate.user.id : null,
  }

  const { data, error } = await supabase
    .from('base_juridica_itens')
    .insert(row)
    .select('*')
    .maybeSingle()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }
  void invalidarGatePorMudanca({
    motivo: 'base',
    updated_by: gate.user.id,
  })
  return NextResponse.json({
    item: data ? rowParaItem(data as Record<string, unknown>) : null,
  })
}

/** PUT — atualizar / marcar revisado (super admin). */
export async function PUT(req: NextRequest) {
  const supabase = await supabaseFromCookies()
  const gate = await requireSuperAdmin(supabase)
  if (!gate.ok) return gate.response

  let body: BodyItem
  try {
    body = (await req.json()) as BodyItem
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 })
  }

  const id = String(body.id || '').trim()
  if (!id) {
    return NextResponse.json({ error: 'id obrigatório' }, { status: 400 })
  }

  const patch: Record<string, unknown> = {}
  if (body.tipo != null) {
    if (!validarTipo(String(body.tipo))) {
      return NextResponse.json({ error: 'tipo inválido' }, { status: 400 })
    }
    patch.tipo = body.tipo
  }
  if (body.identificador != null) {
    const identificador = String(body.identificador).trim()
    if (!identificador) {
      return NextResponse.json({ error: 'identificador vazio' }, { status: 400 })
    }
    patch.identificador = identificador
    patch.identificador_norm = chaveIdentificador(identificador)
  }
  if (body.ementa !== undefined) patch.ementa = body.ementa
  if (body.fonte_url !== undefined) patch.fonte_url = body.fonte_url
  if (body.vigencia_inicio !== undefined) patch.vigencia_inicio = body.vigencia_inicio
  if (body.vigencia_fim !== undefined) patch.vigencia_fim = body.vigencia_fim
  if (body.status != null) {
    if (!validarStatus(String(body.status))) {
      return NextResponse.json({ error: 'status inválido' }, { status: 400 })
    }
    patch.status = body.status
  }
  if (body.observacoes !== undefined) patch.observacoes = body.observacoes

  if (body.marcar_revisado) {
    patch.revisado_em = new Date().toISOString()
    patch.revisado_por = gate.user.id
  }

  const { data, error } = await supabase
    .from('base_juridica_itens')
    .update(asDbPatch<'base_juridica_itens'>(patch))
    .eq('id', id)
    .select('*')
    .maybeSingle()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }
  void invalidarGatePorMudanca({
    motivo: 'base',
    updated_by: gate.user.id,
  })
  return NextResponse.json({
    item: data ? rowParaItem(data as Record<string, unknown>) : null,
  })
}

/** DELETE — ?id= (super admin). */
export async function DELETE(req: NextRequest) {
  const supabase = await supabaseFromCookies()
  const gate = await requireSuperAdmin(supabase)
  if (!gate.ok) return gate.response

  const id = (req.nextUrl.searchParams.get('id') || '').trim()
  if (!id) {
    return NextResponse.json({ error: 'id obrigatório' }, { status: 400 })
  }

  const { error } = await supabase.from('base_juridica_itens').delete().eq('id', id)
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }
  void invalidarGatePorMudanca({
    motivo: 'base',
    updated_by: gate.user.id,
  })
  return NextResponse.json({ ok: true })
}
