/**
 * Modo comparação cego (só super admin): gera atual + híbrida, salva avaliação.
 */

import Anthropic from '@anthropic-ai/sdk'
import { createAdminClient } from '@/lib/supabase/admin'
import type { Database } from '@/lib/supabase/database.types'

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { requireSuperAdmin } from '@/lib/auth/super-admin'
import { getSystemPromptParts } from '@/lib/agents'
import {
  gerarPeticaoSmRural,
  montarSystemComCache,
  MODELO_PRINCIPAL,
} from '@/lib/gerar-documento-claude'
import {
  gerarPeticaoHibridaSmRural,
  varsHibridaDeForm,
} from '@/lib/peticoes/hibrida/gerar'
import { estimarCustoBrl } from '@/lib/ia/models'
import { registrarIaUsage } from '@/lib/ia/usage'
import { AGENT_SM_RURAL } from '@/lib/peticao-sm-rural'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

function admin() {
  return createAdminClient()
}

export async function POST(req: Request) {
  try {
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
    const g = await requireSuperAdmin(supabase)
    if (!g.ok) return g.response

    const body = await req.json()
    const formData = (body.formData && typeof body.formData === 'object'
      ? body.formData
      : {}) as Record<string, unknown>
    const clientId = body.clientId || null
    const lawyerId = g.user.id

    const { data: lawyer } = await admin()
      .from('lawyers')
      .select('*')
      .eq('id', lawyerId)
      .maybeSingle()

    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })
    const formJson = JSON.stringify(formData)
    const promptParts = getSystemPromptParts(AGENT_SM_RURAL, lawyer, null, formData)
    const systemBlocks = montarSystemComCache(promptParts)

    const [atual, hibrida] = await Promise.all([
      gerarPeticaoSmRural(anthropic, systemBlocks, formJson),
      gerarPeticaoHibridaSmRural(
        anthropic,
        varsHibridaDeForm(formData, (lawyer || {}) as Record<string, unknown>),
        formJson,
      ),
    ])

    const custoAtual = estimarCustoBrl({
      modelo: MODELO_PRINCIPAL,
      inputTokens: atual.timing.inputTokens,
      outputTokens: atual.timing.outputTokens,
      cacheCreationTokens: atual.timing.cacheCreationTokens,
      cacheReadTokens: atual.timing.cacheReadTokens,
    })
    const custoHibrida = estimarCustoBrl({
      modelo: MODELO_PRINCIPAL,
      inputTokens: hibrida.timing.inputTokens,
      outputTokens: hibrida.timing.outputTokens,
      cacheCreationTokens: hibrida.timing.cacheCreationTokens,
      cacheReadTokens: hibrida.timing.cacheReadTokens,
    })

    // Embaralha A/B
    const atualEhA = Math.random() < 0.5
    const versao_a = atualEhA ? 'atual' : 'hibrida'
    const versao_b = atualEhA ? 'hibrida' : 'atual'
    const texto_a = atualEhA ? atual.text : hibrida.text
    const texto_b = atualEhA ? hibrida.text : atual.text
    const tokens_a = atualEhA
      ? atual.timing.inputTokens + atual.timing.outputTokens
      : hibrida.timing.inputTokens + hibrida.timing.outputTokens
    const tokens_b = atualEhA
      ? hibrida.timing.inputTokens + hibrida.timing.outputTokens
      : atual.timing.inputTokens + atual.timing.outputTokens
    const custo_a_brl = atualEhA ? custoAtual : custoHibrida
    const custo_b_brl = atualEhA ? custoHibrida : custoAtual

    const { data: row, error } = await admin()
      .from('peticao_ab_avaliacoes')
      .insert({
        user_id: lawyerId,
        office_id: lawyer?.office_id || null,
        agent_type: AGENT_SM_RURAL,
        client_id: clientId,
        versao_a,
        versao_b,
        texto_a,
        texto_b,
        tokens_a,
        tokens_b,
        custo_a_brl,
        custo_b_brl,
      })
      .select('id')
      .maybeSingle()

    if (error) {
      return Response.json({ error: error.message }, { status: 500 })
    }

    void registrarIaUsage({
      userId: lawyerId,
      officeId: lawyer?.office_id,
      acao: 'peticao',
      modelo: MODELO_PRINCIPAL,
      ...{
        inputTokens: atual.timing.inputTokens + hibrida.timing.inputTokens,
        outputTokens: atual.timing.outputTokens + hibrida.timing.outputTokens,
        cacheCreationTokens:
          atual.timing.cacheCreationTokens + hibrida.timing.cacheCreationTokens,
        cacheReadTokens:
          atual.timing.cacheReadTokens + hibrida.timing.cacheReadTokens,
      },
      agentType: AGENT_SM_RURAL,
      meta: { ab: true, avaliacaoId: row?.id },
    })

    return Response.json({
      avaliacaoId: row?.id,
      textoA: texto_a,
      textoB: texto_b,
      // Não revela qual é qual
    })
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Erro na comparação'
    return Response.json({ error: msg }, { status: 500 })
  }
}

/** Salva voto cego A/B. */
export async function PATCH(req: Request) {
  try {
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
    const g = await requireSuperAdmin(supabase)
    if (!g.ok) return g.response

    const body = await req.json()
    const id = String(body.avaliacaoId || '').trim()
    const vencedor = String(body.vencedor || '').trim()
    const comentario = String(body.comentario || '').trim() || null

    if (!id || !['A', 'B', 'iguais'].includes(vencedor)) {
      return Response.json({ error: 'Dados inválidos' }, { status: 400 })
    }

    const { error } = await admin()
      .from('peticao_ab_avaliacoes')
      .update({
        vencedor,
        comentario,
        avaliado_em: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('user_id', g.user.id)

    if (error) return Response.json({ error: error.message }, { status: 500 })
    return Response.json({ ok: true })
  } catch (e: unknown) {
    return Response.json(
      { error: e instanceof Error ? e.message : 'Erro' },
      { status: 500 },
    )
  }
}
