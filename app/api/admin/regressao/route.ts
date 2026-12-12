/**
 * Admin — regressão fixa de petições (F3-09).
 * Lista casos, roda um caso (modo sonnet|hibrido), finaliza run e atualiza gate.
 */

import Anthropic from '@anthropic-ai/sdk'
import { createAdminClient } from '@/lib/supabase/admin'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { requireSuperAdmin } from '@/lib/auth/super-admin'
import type { Database } from '@/lib/supabase/database.types'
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
import { AGENT_SM_RURAL } from '@/lib/peticao-sm-rural'
import {
  CASOS_REGRESSAO_LOCAL,
  casosRegressaoProntosParaRodar,
} from '@/lib/fixtures/regressao-casos'
import {
  compararComEsperado,
  resumirRun,
  TAXA_MINIMA_REGRESSAO,
  type CasoRegressao,
  type ResultadoCasoRegressao,
  type EsperadoRegressao,
} from '@/lib/admin/regressao'
import { atualizarQaGate, lerQaGate } from '@/lib/admin/qa-gate'
import { registrarIaUsage } from '@/lib/ia/usage'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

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

function parseCasoRow(row: Record<string, unknown>): CasoRegressao {
  const esperadoRaw =
    row.esperado && typeof row.esperado === 'object'
      ? (row.esperado as EsperadoRegressao)
      : { teses: [], base_legal: [], pedidos: [], numeros: {} }
  return {
    codigo: String(row.codigo),
    titulo: String(row.titulo || row.codigo),
    agent_type: String(row.agent_type || AGENT_SM_RURAL),
    entrada:
      row.entrada && typeof row.entrada === 'object'
        ? (row.entrada as Record<string, unknown>)
        : {},
    esperado: {
      teses: Array.isArray(esperadoRaw.teses) ? esperadoRaw.teses.map(String) : [],
      base_legal: Array.isArray(esperadoRaw.base_legal)
        ? esperadoRaw.base_legal.map(String)
        : [],
      pedidos: Array.isArray(esperadoRaw.pedidos)
        ? esperadoRaw.pedidos.map(String)
        : [],
      numeros:
        esperadoRaw.numeros && typeof esperadoRaw.numeros === 'object'
          ? esperadoRaw.numeros
          : {},
    },
    validado_por_fernando: Boolean(row.validado_por_fernando),
    ativo: row.ativo !== false,
    ordem: Number(row.ordem || 0),
    notas: row.notas != null ? String(row.notas) : null,
  }
}

async function carregarCasos(): Promise<CasoRegressao[]> {
  const { data, error } = await admin()
    .from('peticao_regressao_casos')
    .select('*')
    .order('ordem', { ascending: true })

  if (error || !data?.length) {
    return CASOS_REGRESSAO_LOCAL
  }
  return data.map((r) => parseCasoRow(r as Record<string, unknown>))
}

export async function GET() {
  const g = await gate()
  if (!g.ok) return g.response

  const casos = await carregarCasos()
  const prontos = casosRegressaoProntosParaRodar(casos)
  const { data: runs } = await admin()
    .from('peticao_regressao_runs')
    .select(
      'id, modo, trigger_motivo, total_casos, casos_ok, taxa_acerto, taxa_minima, passou, mensagem, created_at',
    )
    .order('created_at', { ascending: false })
    .limit(15)

  const qa = await lerQaGate()

  return Response.json({
    casos: casos.map((c) => ({
      codigo: c.codigo,
      titulo: c.titulo,
      ativo: c.ativo,
      validado_por_fernando: c.validado_por_fernando,
      ordem: c.ordem,
      notas: c.notas,
      temEntrada: Boolean(
        String(c.entrada.nome || c.entrada.nome_completo || '').trim(),
      ),
      esperadoResumo: {
        teses: c.esperado.teses.length,
        base_legal: c.esperado.base_legal.length,
        pedidos: c.esperado.pedidos.length,
        numeros: Object.keys(c.esperado.numeros || {}).length,
      },
    })),
    prontosParaRodar: prontos.map((c) => c.codigo),
    taxaMinima: TAXA_MINIMA_REGRESSAO,
    runs: runs || [],
    gate: qa,
  })
}

export async function POST(req: Request) {
  const g = await gate()
  if (!g.ok) return g.response

  const body = await req.json()
  const acao = String(body.acao || 'rodar_caso').trim()
  const modo = String(body.modo || 'hibrido').trim() as 'sonnet' | 'hibrido'
  if (!['sonnet', 'hibrido'].includes(modo)) {
    return Response.json({ error: 'modo deve ser sonnet|hibrido' }, { status: 400 })
  }

  if (acao === 'finalizar') {
    const resultados = Array.isArray(body.resultados)
      ? (body.resultados as ResultadoCasoRegressao[])
      : []
    const trigger = String(body.triggerMotivo || 'botao_admin')
    const resumo = resumirRun(resultados, TAXA_MINIMA_REGRESSAO)

    const { data: run, error } = await admin()
      .from('peticao_regressao_runs')
      .insert({
        user_id: g.user.id,
        modo,
        trigger_motivo: trigger,
        total_casos: resumo.total_casos,
        casos_ok: resumo.casos_ok,
        taxa_acerto: resumo.taxa_acerto,
        taxa_minima: TAXA_MINIMA_REGRESSAO,
        passou: resumo.passou,
        detalhes: resultados,
        mensagem: resumo.mensagem,
      })
      .select('*')
      .maybeSingle()

    if (error) {
      return Response.json({ error: error.message }, { status: 500 })
    }

    const gateRow = await atualizarQaGate({
      regressao_ok: resumo.passou,
      regressao_run_id: run?.id ?? null,
      updated_by: g.user.id,
    })

    return Response.json({
      run,
      resumo,
      gate: gateRow,
      ativar: resumo.passou
        ? 'Regressão OK — confirme também o A/B antes de ativar a flag.'
        : 'Não ativar — taxa de acerto abaixo do mínimo.',
    })
  }

  // rodar_caso
  const codigo = String(body.codigo || '').trim()
  if (!codigo) {
    return Response.json({ error: 'codigo obrigatório' }, { status: 400 })
  }

  const casos = await carregarCasos()
  const caso = casos.find((c) => c.codigo === codigo)
  if (!caso) {
    return Response.json({ error: 'Caso não encontrado' }, { status: 404 })
  }
  if (!casosRegressaoProntosParaRodar([caso]).length) {
    return Response.json(
      {
        error:
          'Caso sem entrada/esperado preenchidos. Valide com o Fernando antes de rodar.',
      },
      { status: 400 },
    )
  }

  const { data: lawyer } = await admin()
    .from('lawyers')
    .select('*')
    .eq('id', g.user.id)
    .maybeSingle()

  try {
    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })
    const formData = caso.entrada
    const formJson = JSON.stringify(formData)
    let text = ''
    let timing = {
      inputTokens: 0,
      outputTokens: 0,
      cacheCreationTokens: 0,
      cacheReadTokens: 0,
      totalIaMs: 0,
    }

    if (modo === 'sonnet') {
      const promptParts = getSystemPromptParts(
        AGENT_SM_RURAL,
        lawyer,
        null,
        formData,
      )
      const systemBlocks = montarSystemComCache(promptParts)
      const r = await gerarPeticaoSmRural(anthropic, systemBlocks, formJson)
      text = r.text
      timing = r.timing
    } else {
      const r = await gerarPeticaoHibridaSmRural(
        anthropic,
        varsHibridaDeForm(formData, (lawyer || {}) as Record<string, unknown>),
        formJson,
      )
      text = r.text
      timing = r.timing
    }

    void registrarIaUsage({
      userId: g.user.id,
      officeId: lawyer?.office_id,
      acao: modo === 'hibrido' ? 'peticao_hibrida' : 'peticao',
      modelo: MODELO_PRINCIPAL,
      inputTokens: timing.inputTokens,
      outputTokens: timing.outputTokens,
      cacheCreationTokens: timing.cacheCreationTokens,
      cacheReadTokens: timing.cacheReadTokens,
      agentType: AGENT_SM_RURAL,
      meta: { regressao: true, codigo },
    })

    const cmp = compararComEsperado(text, caso.esperado)
    const resultado: ResultadoCasoRegressao = {
      codigo: caso.codigo,
      titulo: caso.titulo,
      ok: cmp.ok,
      checks: cmp.checks,
      acertos: cmp.acertos,
      total: cmp.total,
      taxa: cmp.taxa,
    }

    return Response.json({
      resultado,
      preview: text.slice(0, 1500),
      tempoMs: timing.totalIaMs,
    })
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Erro na geração'
    const resultado: ResultadoCasoRegressao = {
      codigo: caso.codigo,
      titulo: caso.titulo,
      ok: false,
      checks: [],
      acertos: 0,
      total: 0,
      taxa: 0,
      erroGeracao: msg,
    }
    return Response.json({ resultado, error: msg }, { status: 500 })
  }
}
