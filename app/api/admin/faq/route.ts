import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { requireSuperAdmin } from '@/lib/auth/super-admin'
import {
  STATUS_FAQ,
  rowParaFaq,
  type StatusFaq,
} from '@/lib/ia/faq'
import type { Database } from '@/lib/supabase/database.types'
import { asDbPatch } from '@/lib/supabase/as-db-patch'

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

function parseVariacoes(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((v) => String(v).trim()).filter(Boolean)
  }
  if (typeof raw === 'string') {
    return raw
      .split(/\r?\n|;/)
      .map((v) => v.trim())
      .filter(Boolean)
  }
  return []
}

function validarStatus(s: string): s is StatusFaq {
  return (STATUS_FAQ as string[]).includes(s)
}

/** GET — lista FAQ (super admin). ?q=&status=&id= */
export async function GET(req: NextRequest) {
  const supabase = await supabaseFromCookies()
  const gate = await requireSuperAdmin(supabase)
  if (!gate.ok) return gate.response

  const q = (req.nextUrl.searchParams.get('q') || '').trim()
  const status = (req.nextUrl.searchParams.get('status') || '').trim()
  const id = (req.nextUrl.searchParams.get('id') || '').trim()

  try {
    if (id) {
      const { data, error } = await supabase
        .from('ia_faq')
        .select('*')
        .eq('id', id)
        .maybeSingle()
      if (error) {
        return NextResponse.json({ item: null, aviso: error.message })
      }
      return NextResponse.json({
        item: data ? rowParaFaq(data as Record<string, unknown>) : null,
      })
    }

    let query = supabase
      .from('ia_faq')
      .select('*')
      .order('usos_count', { ascending: false })
      .order('updated_at', { ascending: false })
      .limit(300)

    if (status) query = query.eq('status', status)
    if (q) {
      const like = `%${q.replace(/%/g, '')}%`
      query = query.or(
        `pergunta_canonica.ilike.${like},resposta_revisada.ilike.${like},texto_busca.ilike.${like}`,
      )
    }

    const { data, error } = await query
    if (error) {
      return NextResponse.json({ itens: [], aviso: error.message })
    }

    const itens = (data || []).map((r) => rowParaFaq(r as Record<string, unknown>))
    return NextResponse.json({ itens, total: itens.length })
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'erro'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}

type BodyFaq = {
  id?: string
  pergunta_canonica?: string
  variacoes?: unknown
  resposta_revisada?: string
  fonte_item_id?: string | null
  status?: string
  validade_ate?: string | null
  observacoes?: string | null
  marcar_revisado?: boolean
}

/** POST — cria FAQ */
export async function POST(req: NextRequest) {
  const supabase = await supabaseFromCookies()
  const gate = await requireSuperAdmin(supabase)
  if (!gate.ok) return gate.response

  let body: BodyFaq
  try {
    body = (await req.json()) as BodyFaq
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 })
  }

  const pergunta = String(body.pergunta_canonica || '').trim()
  const resposta = String(body.resposta_revisada || '').trim()
  if (!pergunta || !resposta) {
    return NextResponse.json(
      { error: 'pergunta_canonica e resposta_revisada são obrigatórios' },
      { status: 400 },
    )
  }

  const status = String(body.status || 'rascunho')
  if (!validarStatus(status)) {
    return NextResponse.json({ error: 'status inválido' }, { status: 400 })
  }

  const now = new Date().toISOString()
  const insert: Database['public']['Tables']['ia_faq']['Insert'] = {
    pergunta_canonica: pergunta,
    variacoes: parseVariacoes(body.variacoes),
    resposta_revisada: resposta,
    fonte_item_id: body.fonte_item_id || null,
    status,
    validade_ate: body.validade_ate || null,
    observacoes: body.observacoes || null,
    revisado_em: body.marcar_revisado ? now : null,
    revisado_por: body.marcar_revisado ? gate.user.id : null,
  }

  const { data, error } = await supabase
    .from('ia_faq')
    .insert(insert)
    .select('*')
    .maybeSingle()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }
  return NextResponse.json({
    item: data ? rowParaFaq(data as Record<string, unknown>) : null,
  })
}

/** PUT — atualiza FAQ */
export async function PUT(req: NextRequest) {
  const supabase = await supabaseFromCookies()
  const gate = await requireSuperAdmin(supabase)
  if (!gate.ok) return gate.response

  let body: BodyFaq
  try {
    body = (await req.json()) as BodyFaq
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 })
  }

  const id = String(body.id || '').trim()
  if (!id) {
    return NextResponse.json({ error: 'id obrigatório' }, { status: 400 })
  }

  const patch: Record<string, unknown> = {}
  if (body.pergunta_canonica != null) {
    patch.pergunta_canonica = String(body.pergunta_canonica).trim()
  }
  if (body.resposta_revisada != null) {
    patch.resposta_revisada = String(body.resposta_revisada).trim()
  }
  if (body.variacoes != null) {
    patch.variacoes = parseVariacoes(body.variacoes)
  }
  if (body.fonte_item_id !== undefined) {
    patch.fonte_item_id = body.fonte_item_id || null
  }
  if (body.status != null) {
    if (!validarStatus(body.status)) {
      return NextResponse.json({ error: 'status inválido' }, { status: 400 })
    }
    patch.status = body.status
  }
  if (body.validade_ate !== undefined) {
    patch.validade_ate = body.validade_ate || null
  }
  if (body.observacoes !== undefined) {
    patch.observacoes = body.observacoes || null
  }
  if (body.marcar_revisado) {
    patch.revisado_em = new Date().toISOString()
    patch.revisado_por = gate.user.id
  }

  const { data, error } = await supabase
    .from('ia_faq')
    .update(asDbPatch<'ia_faq'>(patch))
    .eq('id', id)
    .select('*')
    .maybeSingle()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }
  return NextResponse.json({
    item: data ? rowParaFaq(data as Record<string, unknown>) : null,
  })
}

/** DELETE — remove FAQ */
export async function DELETE(req: NextRequest) {
  const supabase = await supabaseFromCookies()
  const gate = await requireSuperAdmin(supabase)
  if (!gate.ok) return gate.response

  const id = (req.nextUrl.searchParams.get('id') || '').trim()
  if (!id) {
    return NextResponse.json({ error: 'id obrigatório' }, { status: 400 })
  }

  const { error } = await supabase.from('ia_faq').delete().eq('id', id)
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }
  return NextResponse.json({ ok: true })
}
