import {
  createAdminClient,
  normalizeAdminSupabaseError,
} from '@/lib/supabase/admin'
import { requireSuperAdminRequest } from '@/lib/auth/require-super-admin-request'
import { precoPlanoBrl } from '@/lib/ia/usage'
import { custoMaxPrevistoPlano } from '@/lib/ia/modelos'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const ACOES_MEDIA: Record<string, string[]> = {
  peticao: ['peticao', 'peticao_hibrida'],
  mensagem: ['chat', 'assistente_peticao', 'peticao_trecho', 'chat_resumo'],
  contrato: ['contrato', 'contrato_ia', 'procuracao', 'procuracao_ia'],
  analise: ['analise', 'analise_previdenciaria', 'avaliar_peticao'],
  anexo: ['anexo', 'extracao_pdf'],
}

type UsageRow = {
  user_id: string | null
  office_id: string | null
  acao: string
  modelo: string
  input_tokens: number | null
  output_tokens: number | null
  cache_creation_tokens: number | null
  cache_read_tokens: number | null
  custo_brl: number | null
  custo_usd?: number | null
  created_at: string
}

/**
 * Agregados de custo de IA no mês corrente (por ação, usuário e plano).
 * Custo médio por petição/mensagem/contrato/análise/anexo.
 * Alertas: 70% do preço do plano e custo máximo previsto (Autônomo 30 / Pequeno 80 / Médio 200).
 */
export async function GET(req: Request) {
  const gate = await requireSuperAdminRequest(req)
  if (!gate.ok) return gate.response

  let admin
  try {
    admin = createAdminClient()
  } catch (e) {
    const err = normalizeAdminSupabaseError(e)
    return Response.json({ error: err.message }, { status: 503 })
  }

  const mesInicio = new Date()
  mesInicio.setDate(1)
  mesInicio.setHours(0, 0, 0, 0)

  let lista: UsageRow[] = []
  let temUsd = true

  const comUsd = await admin
    .from('ia_usage')
    .select(
      'user_id, office_id, acao, modelo, input_tokens, output_tokens, cache_creation_tokens, cache_read_tokens, custo_brl, custo_usd, created_at',
    )
    .gte('created_at', mesInicio.toISOString())
    .limit(20000)

  if (comUsd.error) {
    temUsd = false
    const semUsd = await admin
      .from('ia_usage')
      .select(
        'user_id, office_id, acao, modelo, input_tokens, output_tokens, cache_creation_tokens, cache_read_tokens, custo_brl, created_at',
      )
      .gte('created_at', mesInicio.toISOString())
      .limit(20000)

    if (semUsd.error) {
      return Response.json(
        {
          ok: false,
          error: semUsd.error.message,
          hint: 'Rode as migrations 20261226_ia_usage.sql e _COPIAR_NO_SUPABASE_20261214_A2_ia_custo.sql no Supabase',
          por_acao: [],
          por_usuario: [],
          por_plano: [],
          custo_medio: {},
          alertas_70: [],
          alertas_custo: [],
          alertas_custo_max: [],
          total_custo_brl: 0,
          total_custo_usd: 0,
          total_chamadas: 0,
          total_requisicoes: 0,
          total_input_tokens: 0,
          total_output_tokens: 0,
        },
        { status: 200 },
      )
    }
    lista = (semUsd.data || []) as UsageRow[]
  } else {
    lista = (comUsd.data || []) as UsageRow[]
  }

  const porAcao = new Map<
    string,
    { acao: string; chamadas: number; custo: number; custoUsd: number; tokens: number }
  >()
  const porUser = new Map<
    string,
    { user_id: string; chamadas: number; custo: number; custoUsd: number; tokens: number }
  >()

  let totalCusto = 0
  let totalUsd = 0
  let totalInputTokens = 0
  let totalOutputTokens = 0
  for (const r of lista) {
    const custo = Number(r.custo_brl) || 0
    const custoUsd = temUsd ? Number(r.custo_usd) || 0 : 0
    const inputTok = Number(r.input_tokens) || 0
    const outputTok = Number(r.output_tokens) || 0
    const tokens =
      inputTok +
      outputTok +
      (Number(r.cache_creation_tokens) || 0) +
      (Number(r.cache_read_tokens) || 0)
    totalCusto += custo
    totalUsd += custoUsd
    totalInputTokens += inputTok
    totalOutputTokens += outputTok

    const a = String(r.acao || 'outro')
    const curA = porAcao.get(a) || {
      acao: a,
      chamadas: 0,
      custo: 0,
      custoUsd: 0,
      tokens: 0,
    }
    curA.chamadas += 1
    curA.custo += custo
    curA.custoUsd += custoUsd
    curA.tokens += tokens
    porAcao.set(a, curA)

    const uid = String(r.user_id || 'desconhecido')
    const curU = porUser.get(uid) || {
      user_id: uid,
      chamadas: 0,
      custo: 0,
      custoUsd: 0,
      tokens: 0,
    }
    curU.chamadas += 1
    curU.custo += custo
    curU.custoUsd += custoUsd
    curU.tokens += tokens
    porUser.set(uid, curU)
  }

  const custoMedio: Record<
    string,
    { chamadas: number; custo_total_brl: number; custo_medio_brl: number }
  > = {}
  for (const [chave, acoes] of Object.entries(ACOES_MEDIA)) {
    let chamadas = 0
    let custo = 0
    for (const a of acoes) {
      const row = porAcao.get(a)
      if (!row) continue
      chamadas += row.chamadas
      custo += row.custo
    }
    custoMedio[chave] = {
      chamadas,
      custo_total_brl: Math.round(custo * 10000) / 10000,
      custo_medio_brl: chamadas
        ? Math.round((custo / chamadas) * 10000) / 10000
        : 0,
    }
  }

  const userIds = [...porUser.keys()].filter((id) => id !== 'desconhecido')
  const { data: lawyers } = userIds.length
    ? await admin.from('lawyers').select('id, name, email, plan').in('id', userIds)
    : { data: [] as Array<{ id: string; name: string; email: string; plan: string }> }

  const lawyerMap = new Map((lawyers || []).map((l) => [l.id, l]))
  const porPlano = new Map<
    string,
    { plan: string; plano: string; usuarios: number; custo: number; requisicoes: number }
  >()
  const alertas70: Array<{
    user_id: string
    nome: string
    email: string
    plan: string
    custo_brl: number
    preco_plano: number
    preco_plano_brl: number
    pct: number
    percentual: number
  }> = []
  const alertasCustoMax: Array<{
    user_id: string
    nome: string
    email: string
    plan: string
    custo_brl: number
    custo_max_previsto: number
    pct: number
  }> = []

  const porUsuario = [...porUser.values()]
    .map((u) => {
      const l = lawyerMap.get(u.user_id)
      const planRaw = l?.plan != null ? String(l.plan).trim() : ''
      const plan = planRaw || 'Sem plano'
      const preco = plan === 'Sem plano' ? 0 : precoPlanoBrl(plan)
      const maxPrevisto = plan === 'Sem plano' ? 0 : custoMaxPrevistoPlano(plan)
      const custoBrl = Math.round((Number(u.custo) || 0) * 10000) / 10000
      const requisicoes = Number(u.chamadas) || 0
      const pctPlano = preco > 0 ? (custoBrl / preco) * 100 : 0
      const pctMax = maxPrevisto > 0 ? (custoBrl / maxPrevisto) * 100 : 0

      if (preco > 0 && pctPlano >= 70) {
        const pct = Math.round(pctPlano * 10) / 10
        alertas70.push({
          user_id: u.user_id,
          nome: l?.name || '',
          email: l?.email || '',
          plan,
          custo_brl: custoBrl,
          preco_plano: preco,
          preco_plano_brl: preco,
          pct,
          percentual: pct,
        })
      }
      if (maxPrevisto > 0 && custoBrl >= maxPrevisto) {
        alertasCustoMax.push({
          user_id: u.user_id,
          nome: l?.name || '',
          email: l?.email || '',
          plan,
          custo_brl: custoBrl,
          custo_max_previsto: maxPrevisto,
          pct: Math.round(pctMax * 10) / 10,
        })
      }

      const curP = porPlano.get(plan) || {
        plan,
        plano: plan,
        usuarios: 0,
        custo: 0,
        requisicoes: 0,
      }
      curP.usuarios += 1
      curP.custo += custoBrl
      curP.requisicoes += requisicoes
      porPlano.set(plan, curP)

      return {
        user_id: u.user_id,
        nome: l?.name || '—',
        email: l?.email || '',
        plan,
        chamadas: requisicoes,
        requisicoes,
        tokens: Number(u.tokens) || 0,
        custo: custoBrl,
        custo_brl: custoBrl,
        custo_usd: Math.round((Number(u.custoUsd) || 0) * 1_000_000) / 1_000_000,
        custo_max_previsto: maxPrevisto,
      }
    })
    .sort((a, b) => b.custo_brl - a.custo_brl)

  const mesLabel = `${mesInicio.getFullYear()}-${String(mesInicio.getMonth() + 1).padStart(2, '0')}`

  return Response.json({
    ok: true,
    mes: mesLabel,
    mes_inicio: mesInicio.toISOString(),
    total_custo_brl: Math.round(totalCusto * 10000) / 10000,
    total_custo_usd: Math.round(totalUsd * 1_000_000) / 1_000_000,
    total_chamadas: lista.length,
    total_requisicoes: lista.length,
    total_input_tokens: totalInputTokens,
    total_output_tokens: totalOutputTokens,
    custo_medio: custoMedio,
    por_acao: [...porAcao.values()]
      .map((x) => {
        const custoBrl = Math.round((Number(x.custo) || 0) * 10000) / 10000
        const chamadas = Number(x.chamadas) || 0
        return {
          acao: x.acao || 'outro',
          chamadas,
          requisicoes: chamadas,
          tokens: Number(x.tokens) || 0,
          custo: custoBrl,
          custo_brl: custoBrl,
          custo_usd: Math.round((Number(x.custoUsd) || 0) * 1_000_000) / 1_000_000,
          custo_medio_brl: chamadas
            ? Math.round((custoBrl / chamadas) * 10000) / 10000
            : 0,
        }
      })
      .sort((a, b) => b.custo_brl - a.custo_brl),
    por_usuario: porUsuario,
    por_plano: [...porPlano.values()]
      .map((x) => {
        const custoBrl = Math.round((Number(x.custo) || 0) * 10000) / 10000
        return {
          plan: x.plan || 'Sem plano',
          plano: x.plano || x.plan || 'Sem plano',
          usuarios: Number(x.usuarios) || 0,
          requisicoes: Number(x.requisicoes) || 0,
          custo: custoBrl,
          custo_brl: custoBrl,
        }
      })
      .sort((a, b) => b.custo_brl - a.custo_brl),
    alertas_70: [...alertas70].sort((a, b) => b.pct - a.pct),
    alertas_custo: [...alertas70].sort((a, b) => b.pct - a.pct),
    alertas_custo_max: [...alertasCustoMax].sort((a, b) => b.pct - a.pct),
  })
}
