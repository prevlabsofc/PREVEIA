/**
 * Painel Admin — custos de IA, flags e métricas de qualidade / A/B.
 */


import { createAdminClient } from '@/lib/supabase/admin'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { requireSuperAdmin } from '@/lib/auth/super-admin'
import { precoPlanoBrl } from '@/lib/ia/usage'
import { custoMaxPrevistoPlano } from '@/lib/ia/modelos'
import {
  FLAG_PETICAO_HIBRIDA_SM_RURAL,
} from '@/lib/peticoes/hibrida/blocos-sm-rural'
import { podeAtivarFlagHibrida, lerQaGate } from '@/lib/admin/qa-gate'
import type { Database } from '@/lib/supabase/database.types'

const ACOES_MEDIA: Record<string, string[]> = {
  peticao: ['peticao', 'peticao_hibrida'],
  mensagem: ['chat', 'assistente_peticao', 'peticao_trecho', 'chat_resumo'],
  contrato: ['contrato', 'contrato_ia', 'procuracao', 'procuracao_ia'],
  analise: ['analise', 'analise_previdenciaria', 'avaliar_peticao'],
  anexo: ['anexo', 'extracao_pdf'],
}

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function admin() {
  return createAdminClient()
}

async function gate() {
  const cookieStore = await cookies()
  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: () => {},
      },
    },
  )
  return requireSuperAdmin(supabase)
}

export async function GET() {
  const g = await gate()
  if (!g.ok) return g.response

  const sb = admin()
  const inicioMes = new Date()
  inicioMes.setDate(1)
  inicioMes.setHours(0, 0, 0, 0)
  const iso = inicioMes.toISOString()

  const [
    usageRes,
    flagsRes,
    abRes,
    docsRes,
    lawyersRes,
  ] = await Promise.all([
    sb.from('ia_usage').select('*').gte('created_at', iso).order('created_at', { ascending: false }).limit(5000),
    sb.from('feature_flags').select('*').order('chave'),
    sb.from('peticao_ab_avaliacoes').select('vencedor, versao_a, versao_b, custo_a_brl, custo_b_brl, agent_type, avaliado_em').not('vencedor', 'is', null).limit(2000),
    sb.from('documents').select('id, agent_type, geracao_modo, regeneracoes, edicoes_pos_geracao, created_at').gte('created_at', iso).limit(5000),
    sb.from('lawyers').select('id, name, email, plan, office_id').limit(5000),
  ])
  const qaGate = await lerQaGate()

  const usage = usageRes.data || []
  const lawyers = lawyersRes.data || []
  const lawyerMap = new Map(lawyers.map((l) => [l.id, l]))

  const porAcao: Record<string, { custo: number; chamadas: number; tokensIn: number; tokensOut: number }> = {}
  const porUsuario: Record<string, { custo: number; chamadas: number; nome: string; plan: string }> = {}
  const porPlano: Record<string, { custo: number; chamadas: number }> = {}

  for (const u of usage) {
    const acao = String(u.acao || 'outro')
    if (!porAcao[acao]) porAcao[acao] = { custo: 0, chamadas: 0, tokensIn: 0, tokensOut: 0 }
    porAcao[acao].custo += Number(u.custo_brl || 0)
    porAcao[acao].chamadas += 1
    porAcao[acao].tokensIn += Number(u.input_tokens || 0)
    porAcao[acao].tokensOut += Number(u.output_tokens || 0)

    const uid = String(u.user_id || 'desconhecido')
    const lw = lawyerMap.get(uid)
    if (!porUsuario[uid]) {
      porUsuario[uid] = {
        custo: 0,
        chamadas: 0,
        nome: lw?.name || uid.slice(0, 8),
        plan: String(lw?.plan || 'trial'),
      }
    }
    porUsuario[uid].custo += Number(u.custo_brl || 0)
    porUsuario[uid].chamadas += 1

    const plan = String(lw?.plan || 'trial').toLowerCase()
    if (!porPlano[plan]) porPlano[plan] = { custo: 0, chamadas: 0 }
    porPlano[plan].custo += Number(u.custo_brl || 0)
    porPlano[plan].chamadas += 1
  }

  const alertas70: Array<{ userId: string; nome: string; plan: string; custo: number; limite: number; pct: number }> = []
  const alertasCustoMax: Array<{
    userId: string
    nome: string
    plan: string
    custo: number
    custoMaxPrevisto: number
    pct: number
  }> = []
  for (const [uid, row] of Object.entries(porUsuario)) {
    const preco = precoPlanoBrl(row.plan)
    if (preco > 0) {
      const pct = (row.custo / preco) * 100
      if (pct >= 70) {
        alertas70.push({
          userId: uid,
          nome: row.nome,
          plan: row.plan,
          custo: Math.round(row.custo * 100) / 100,
          limite: preco,
          pct: Math.round(pct),
        })
      }
    }
    const maxPrevisto = custoMaxPrevistoPlano(row.plan)
    if (maxPrevisto > 0 && row.custo >= maxPrevisto) {
      alertasCustoMax.push({
        userId: uid,
        nome: row.nome,
        plan: row.plan,
        custo: Math.round(row.custo * 100) / 100,
        custoMaxPrevisto: maxPrevisto,
        pct: Math.round((row.custo / maxPrevisto) * 100),
      })
    }
  }

  const custoMedio: Record<
    string,
    { chamadas: number; custoTotal: number; custoMedio: number }
  > = {}
  for (const [chave, acoes] of Object.entries(ACOES_MEDIA)) {
    let chamadas = 0
    let custo = 0
    for (const a of acoes) {
      const row = porAcao[a]
      if (!row) continue
      chamadas += row.chamadas
      custo += row.custo
    }
    custoMedio[chave] = {
      chamadas,
      custoTotal: Math.round(custo * 100) / 100,
      custoMedio: chamadas ? Math.round((custo / chamadas) * 10000) / 10000 : 0,
    }
  }

  const docs = docsRes.data || []
  const qualidadePorTipo: Record<
    string,
    { total: number; regeneracoes: number; edicoes: number; hibrida: number; atual: number }
  > = {}
  for (const d of docs) {
    const t = String(d.agent_type || 'outro')
    if (!qualidadePorTipo[t]) {
      qualidadePorTipo[t] = { total: 0, regeneracoes: 0, edicoes: 0, hibrida: 0, atual: 0 }
    }
    qualidadePorTipo[t].total += 1
    qualidadePorTipo[t].regeneracoes += Number(d.regeneracoes || 0)
    qualidadePorTipo[t].edicoes += Number(d.edicoes_pos_geracao || 0)
    if (d.geracao_modo === 'hibrida') qualidadePorTipo[t].hibrida += 1
    else qualidadePorTipo[t].atual += 1
  }

  const ab = abRes.data || []
  const placar = { A: 0, B: 0, iguais: 0, total: ab.length }
  let custoMedioAtual = 0
  let custoMedioHibrida = 0
  let nAtual = 0
  let nHibrida = 0
  for (const ev of ab) {
    if (ev.vencedor === 'A') placar.A++
    else if (ev.vencedor === 'B') placar.B++
    else if (ev.vencedor === 'iguais') placar.iguais++
    // Mapear custo real por versão
    for (const side of ['a', 'b'] as const) {
      const versao = side === 'a' ? ev.versao_a : ev.versao_b
      const custo = Number(side === 'a' ? ev.custo_a_brl : ev.custo_b_brl) || 0
      if (versao === 'atual' || versao === 'sonnet') {
        custoMedioAtual += custo
        nAtual++
      } else if (versao === 'hibrida' || versao === 'hibrido') {
        custoMedioHibrida += custo
        nHibrida++
      }
    }
  }

  const custoMes = usage.reduce((s, u) => s + Number(u.custo_brl || 0), 0)

  return Response.json({
    periodo: { inicio: iso },
    custoMes: Math.round(custoMes * 100) / 100,
    custoMedioPorFuncao: custoMedio,
    porAcao,
    porUsuario: Object.entries(porUsuario)
      .map(([id, v]) => ({
        id,
        ...v,
        custo: Math.round(v.custo * 100) / 100,
        custoMaxPrevisto: custoMaxPrevistoPlano(v.plan),
      }))
      .sort((a, b) => b.custo - a.custo)
      .slice(0, 50),
    porPlano,
    alertas70: alertas70.sort((a, b) => b.pct - a.pct),
    alertasCustoMax: alertasCustoMax.sort((a, b) => b.pct - a.pct),
    qualidadePorTipo,
    featureFlags: flagsRes.data || [],
    flagHibridaChave: FLAG_PETICAO_HIBRIDA_SM_RURAL,
    ab: {
      placar,
      custoMedioAtual: nAtual ? Math.round((custoMedioAtual / nAtual) * 10000) / 10000 : null,
      custoMedioHibrida: nHibrida ? Math.round((custoMedioHibrida / nHibrida) * 10000) / 10000 : null,
    },
    qaGate,
  })
}

export async function PATCH(req: Request) {
  const g = await gate()
  if (!g.ok) return g.response

  const body = await req.json()
  const chave = String(body.chave || '').trim()
  if (!chave) return Response.json({ error: 'chave obrigatória' }, { status: 400 })
  const enabled = Boolean(body.enabled)

  // Ligar híbrido só se A/B + regressão liberarem o gate (F3-08 / F3-09)
  if (enabled && chave === FLAG_PETICAO_HIBRIDA_SM_RURAL) {
    const check = await podeAtivarFlagHibrida(chave)
    if (!check.ok) {
      return Response.json(
        { error: check.mensagem, naoAtivar: true },
        { status: 403 },
      )
    }
  }

  const { error } = await admin()
    .from('feature_flags')
    .upsert(
      {
        chave,
        enabled,
        updated_at: new Date().toISOString(),
        updated_by: g.user.id,
      },
      { onConflict: 'chave' },
    )
  if (error) return Response.json({ error: error.message }, { status: 500 })
  return Response.json({ ok: true, chave, enabled })
}
