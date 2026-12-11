import { createClient } from '@supabase/supabase-js'
import { verificarTokenDescadastro } from '@/lib/lembretes-ativacao/token-descadastro'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function admin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  )
}

/** POST { token } — desliga receber_lembretes sem login (LGPD). */
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}))
    const token = String(body?.token || '').trim()
    if (!token) {
      return Response.json({ error: 'token obrigatório' }, { status: 400 })
    }

    const check = verificarTokenDescadastro(token)
    if (!check.ok) {
      return Response.json({ error: check.erro }, { status: 400 })
    }

    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return Response.json({ error: 'service role ausente' }, { status: 503 })
    }

    const { error } = await admin()
      .from('lawyers')
      .update({ receber_lembretes: false })
      .eq('id', check.userId)

    if (error) {
      return Response.json({ error: error.message }, { status: 500 })
    }

    return Response.json({ ok: true })
  } catch (e: unknown) {
    return Response.json(
      { error: e instanceof Error ? e.message : 'erro' },
      { status: 500 }
    )
  }
}
