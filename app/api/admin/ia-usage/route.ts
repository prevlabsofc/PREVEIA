import { createClient } from '@supabase/supabase-js'
import { requireSuperAdminRequest } from '@/lib/auth/require-super-admin-request'
import { precoPlanoBrl } from '@/lib/ia/usage'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Agregados de custo de IA no mês corrente (por ação, usuário e plano).
 * Alerta: usuários com custo > 70% do preço do plano.
 */
export async function GET(req: Request) {
  const gate = await requireSuperAdminRequest(req)
  if (!gate.ok) return gate.response

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || serviceKey.split('.').length !== 3) {
    return Response.json(
      { error: 'SUPABASE_SERVICE_ROLE_KEY inválida ou ausente' },
      { status: 503 },
    )
  }

  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, serviceKey, {
    auth: { persistSession: false },
  })

  const mesInicio = new Date()
  mesInicio.setDate(1)
  mesInicio.setHours(0, 0, 0, 0)

  const { data: rows, error } = await admin
    .from('ia_usage')
    .select(
      'user_id, office_id, acao, modelo, input_tokens, output_tokens, cache_creation_tokens, cache_read_tokens, custo_brl, created_at',
    )
    .gte('created_at', mesInicio.toISOString())
    .limit(20000)

  if (error) {
    return Response.json(
      {
        ok: false,
        error: error.message,
        hint: 'Rode a migration 20261226_ia_usage.sql no Supabase',
        por_acao: [],
        por_usuario: [],
        por_plano: [],
        alertas_70: [],
        total_custo_brl: 0,
        total_chamadas: 0,
      },
      { status: 200 },
    )
  }

  const lista = rows || []
  const porAcao = new Map<string, { acao: string; chamadas: number; custo: number; tokens: number }>()
  const porUser = new Map<
    string,
    { user_id: string; chamadas: number; custo: number; tokens: number }
  >()

  let totalCusto = 0
  for (const r of lista) {
    const custo = Number(r.custo_brl) || 0
    const tokens =
      (Number(r.input_tokens) || 0) +
      (Number(r.output_tokens) || 0) +
      (Number(r.cache_creation_tokens) || 0) +
      (Number(r.cache_read_tokens) || 0)
    totalCusto += custo

    const a = String(r.acao || 'outro')
    const curA = porAcao.get(a) || { acao: a, chamadas: 0, custo: 0, tokens: 0 }
    curA.chamadas += 1
    curA.custo += custo
    curA.tokens += tokens
    porAcao.set(a, curA)

    const uid = String(r.user_id || 'desconhecido')
    const curU = porUser.get(uid) || { user_id: uid, chamadas: 0, custo: 0, tokens: 0 }
    curU.chamadas += 1
    curU.custo += custo
    curU.tokens += tokens
    porUser.set(uid, curU)
  }

  const userIds = [...porUser.keys()].filter((id) => id !== 'desconhecido')
  const { data: lawyers } = userIds.length
    ? await admin.from('lawyers').select('id, name, email, plan').in('id', userIds)
    : { data: [] as Array<{ id: string; name: string; email: string; plan: string }> }

  const lawyerMap = new Map((lawyers || []).map((l) => [l.id, l]))
  const porPlano = new Map<string, { plano: string; usuarios: number; custo: number }>()
  const alertas70: Array<{
    user_id: string
    nome: string
    email: string
    plan: string
    custo_brl: number
    preco_plano: number
    pct: number
  }> = []

  const porUsuario = [...porUser.values()]
    .map((u) => {
      const l = lawyerMap.get(u.user_id)
      const plan = String(l?.plan || 'trial')
      const preco = precoPlanoBrl(plan)
      const pct = preco > 0 ? (u.custo / preco) * 100 : 0
      if (preco > 0 && pct >= 70) {
        alertas70.push({
          user_id: u.user_id,
          nome: l?.name || '',
          email: l?.email || '',
          plan,
          custo_brl: Math.round(u.custo * 10000) / 10000,
          preco_plano: preco,
          pct: Math.round(pct * 10) / 10,
        })
      }
      const curP = porPlano.get(plan) || { plano: plan, usuarios: 0, custo: 0 }
      curP.usuarios += 1
      curP.custo += u.custo
      porPlano.set(plan, curP)
      return {
        ...u,
        nome: l?.name || null,
        email: l?.email || null,
        plan,
        custo: Math.round(u.custo * 10000) / 10000,
      }
    })
    .sort((a, b) => b.custo - a.custo)

  return Response.json({
    ok: true,
    mes_inicio: mesInicio.toISOString(),
    total_custo_brl: Math.round(totalCusto * 10000) / 10000,
    total_chamadas: lista.length,
    por_acao: [...porAcao.values()]
      .map((x) => ({ ...x, custo: Math.round(x.custo * 10000) / 10000 }))
      .sort((a, b) => b.custo - a.custo),
    por_usuario: porUsuario,
    por_plano: [...porPlano.values()]
      .map((x) => ({ ...x, custo: Math.round(x.custo * 10000) / 10000 }))
      .sort((a, b) => b.custo - a.custo),
    alertas_70: alertas70.sort((a, b) => b.pct - a.pct),
  })
}
