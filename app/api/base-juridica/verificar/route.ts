import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { verificarCitacoes } from '@/lib/base-juridica'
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

/** POST { texto } — retorna citações e se estão vigentes na base. */
export async function POST(req: NextRequest) {
  const supabase = await supabaseFromCookies()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  let texto = ''
  try {
    const body = (await req.json()) as { texto?: string }
    texto = String(body.texto || '')
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 })
  }

  const { citacoes, error } = await verificarCitacoes(texto, { client: supabase })
  return NextResponse.json({
    citacoes,
    naoVerificadas: citacoes.filter((c) => !c.verificada),
    aviso: error || undefined,
  })
}
