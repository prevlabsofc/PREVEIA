import { createClient } from '@supabase/supabase-js'
import { RESULTADO_CPF_INDISPONIVEL } from '@/lib/djen'
import { importarIntimacoesDjen } from '@/lib/intimacoes'
import { rateLimit } from '@/lib/rateLimit'
import type { Database } from '@/lib/supabase/database.types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

type BodyImportacao = {
  modo?: string
  oabNumero?: string
  oabUf?: string
  tribunal?: string
}

/**
 * Busca automática de prazos/andamentos por OAB (via DJEN/CNJ) ou informa a
 * limitação de busca por CPF — ver `lib/djen.ts`. Importa comunicações como
 * prazos `origem = 'djen'` em status `a_confirmar`, com triagem Haiku +
 * cálculo de prazo em código (lib/intimacoes), sem duplicar
 * (`origem_externo_id`).
 */
export async function POST(req: Request) {
  const ip = req.headers.get('x-forwarded-for') || 'unknown'
  if (!rateLimit(ip, 10, 60000)) {
    return Response.json(
      { ok: false, erro: 'limite_excedido', mensagem: 'Muitas buscas seguidas. Aguarde um minuto e tente de novo.' },
      { status: 429 },
    )
  }

  const authHeader = req.headers.get('authorization') || ''
  const token = authHeader.replace(/^Bearer\s+/i, '').trim()
  if (!token) {
    return Response.json({ ok: false, erro: 'nao_autenticado', mensagem: 'Faça login novamente.' }, { status: 401 })
  }

  const supabase = createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { global: { headers: { Authorization: `Bearer ${token}` } } },
  )
  const {
    data: { user },
    error: authErr,
  } = await supabase.auth.getUser()
  if (authErr || !user) {
    return Response.json({ ok: false, erro: 'nao_autenticado', mensagem: 'Faça login novamente.' }, { status: 401 })
  }

  let body: BodyImportacao = {}
  try {
    const parsed: unknown = await req.json()
    if (parsed && typeof parsed === 'object') {
      body = parsed as BodyImportacao
    }
  } catch {
    return Response.json({ ok: false, erro: 'requisicao_invalida', mensagem: 'Requisição inválida.' }, { status: 400 })
  }

  const modo = body.modo === 'cpf' ? 'cpf' : 'oab'

  if (modo === 'cpf') {
    return Response.json(RESULTADO_CPF_INDISPONIVEL, { status: 200 })
  }

  const oabNumero = String(body.oabNumero ?? '')
  const oabUf = String(body.oabUf ?? '')
  const tribunal = body.tribunal ? String(body.tribunal).trim().toUpperCase() : undefined

  const { data: lawyer } = await supabase
    .from('lawyers')
    .select('id, email, name, office_id')
    .eq('id', user.id)
    .maybeSingle()

  let ownerId: string | null = null
  const officeId = (lawyer?.office_id as string | null) || null
  if (officeId) {
    const { data: office } = await supabase
      .from('offices')
      .select('owner_id')
      .eq('id', officeId)
      .maybeSingle()
    ownerId = (office?.owner_id as string | null) || null
  }

  const resultado = await importarIntimacoesDjen(supabase, {
    lawyerId: user.id,
    officeId,
    oabNumero,
    oabUf,
    tribunal,
    ownerId,
    emailResponsavel: (lawyer?.email as string | null) || null,
    nomeResponsavel: (lawyer?.name as string | null) || null,
    usarIa: true,
    notificar: true,
  })

  if (!resultado.ok) {
    const status = resultado.erro === 'oab_invalida' ? 400 : 502
    return Response.json(resultado, { status })
  }

  return Response.json({
    ok: true,
    parcial: resultado.parcial,
    encontradas: resultado.encontradas,
    novas: resultado.novas,
    jaImportadas: resultado.jaImportadas,
    errosTriagem: resultado.errosTriagem,
    prazos: resultado.prazos,
  })
}
