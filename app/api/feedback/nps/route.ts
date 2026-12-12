import { createServerComponentClient } from '@/lib/supabase/server'
import { asDbPatch } from '@/lib/supabase/as-db-patch'
import type { NpsGatilho } from '@/components/feedback/tipos'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const DIA_MS = 24 * 60 * 60 * 1000

function diasEntre(a: Date, b: Date): number {
  return Math.floor((b.getTime() - a.getTime()) / DIA_MS)
}

/**
 * GET — verifica se deve mostrar o prompt NPS.
 * POST — registra nota ou dispensa.
 */
export async function GET() {
  const supabase = await createServerComponentClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return Response.json({ mostrar: false }, { status: 401 })
  }

  const { data: lawyer } = await supabase
    .from('lawyers')
    .select(
      'created_at, docs_trial_used, docs_used_total, nps_ultimo_em, nps_dispensado_em, nps_apos_3_peticoes',
    )
    .eq('id', user.id)
    .maybeSingle()

  if (!lawyer) return Response.json({ mostrar: false })

  const agora = new Date()
  const criado = lawyer.created_at ? new Date(lawyer.created_at) : agora
  const diasUso = Math.max(0, diasEntre(criado, agora))

  const ultimoIso = [lawyer.nps_ultimo_em, lawyer.nps_dispensado_em]
    .filter((x): x is string => Boolean(x))
    .sort()
    .at(-1)
  const ultimo = ultimoIso ? new Date(ultimoIso) : null

  // Cooldown mínimo de 7 dias entre prompts
  if (ultimo && diasEntre(ultimo, agora) < 7) {
    return Response.json({ mostrar: false })
  }

  const peticoes =
    Number(lawyer.docs_used_total ?? lawyer.docs_trial_used ?? 0) || 0

  const por3 =
    peticoes >= 3 && lawyer.nps_apos_3_peticoes !== true
  const por30 =
    diasUso >= 30 && (!ultimo || diasEntre(ultimo, agora) >= 30)

  if (!por3 && !por30) {
    return Response.json({ mostrar: false })
  }

  const gatilho: NpsGatilho = por3 ? '3_peticoes' : '30_dias'
  return Response.json({ mostrar: true, gatilho })
}

export async function POST(req: Request) {
  const supabase = await createServerComponentClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  const body = (await req.json().catch(() => ({}))) as {
    nota?: number
    comentario?: string | null
    gatilho?: string
    dispensar?: boolean
  }

  const gatilhoRaw = String(body.gatilho || 'manual')
  const gatilho: NpsGatilho =
    gatilhoRaw === '30_dias' || gatilhoRaw === '3_peticoes' || gatilhoRaw === 'manual'
      ? gatilhoRaw
      : 'manual'

  const { data: lawyer } = await supabase
    .from('lawyers')
    .select('office_id')
    .eq('id', user.id)
    .maybeSingle()

  const agora = new Date().toISOString()

  if (body.dispensar) {
    const patch: Record<string, unknown> = { nps_dispensado_em: agora }
    if (gatilho === '3_peticoes') patch.nps_apos_3_peticoes = true
    await supabase
      .from('lawyers')
      .update(asDbPatch<'lawyers'>(patch))
      .eq('id', user.id)
    return Response.json({ ok: true, dispensado: true })
  }

  const nota = Number(body.nota)
  if (!Number.isFinite(nota) || nota < 0 || nota > 10 || !Number.isInteger(nota)) {
    return Response.json({ error: 'Nota deve ser inteiro de 0 a 10.' }, { status: 400 })
  }

  const { error } = await supabase.from('feedback_nps').insert({
    lawyer_id: user.id,
    office_id: lawyer?.office_id || null,
    nota,
    comentario: body.comentario ? String(body.comentario).slice(0, 4000) : null,
    gatilho,
  })

  if (error) {
    return Response.json({ error: error.message }, { status: 500 })
  }

  const patch: Record<string, unknown> = { nps_ultimo_em: agora }
  if (gatilho === '3_peticoes') patch.nps_apos_3_peticoes = true
  await supabase
    .from('lawyers')
    .update(asDbPatch<'lawyers'>(patch))
    .eq('id', user.id)

  return Response.json({ ok: true })
}
