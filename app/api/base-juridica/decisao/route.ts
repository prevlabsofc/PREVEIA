import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { chaveIdentificador } from '@/lib/base-juridica/normalizar'
import type { DecisaoCitacao } from '@/lib/base-juridica/types'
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

const DECISOES: DecisaoCitacao[] = ['manter', 'remover', 'substituir']

/** POST — registra decisão sobre citação não verificada. */
export async function POST(req: NextRequest) {
  const supabase = await supabaseFromCookies()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  let body: {
    document_id?: string | null
    citacao?: string
    decisao?: string
    substituicao_identificador?: string | null
    substituicao_item_id?: string | null
  }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 })
  }

  const citacao = String(body.citacao || '').trim()
  const decisao = String(body.decisao || '').trim() as DecisaoCitacao
  if (!citacao) {
    return NextResponse.json({ error: 'citacao obrigatória' }, { status: 400 })
  }
  if (!DECISOES.includes(decisao)) {
    return NextResponse.json({ error: 'decisão inválida' }, { status: 400 })
  }

  const { error } = await supabase.from('base_juridica_citacao_decisoes').insert({
    document_id: body.document_id || null,
    citacao,
    citacao_norm: chaveIdentificador(citacao),
    decisao,
    substituicao_identificador: body.substituicao_identificador || null,
    substituicao_item_id: body.substituicao_item_id || null,
    user_id: user.id,
  })

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }
  return NextResponse.json({ ok: true })
}
