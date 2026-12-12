/**
 * Comparação A/B às cegas (super admin): gera sonnet + híbrido, salva avaliação.
 * POST gera um par; PATCH salva notas por critério (0–10) ou voto legado.
 */

import Anthropic from '@anthropic-ai/sdk'
import { createAdminClient } from '@/lib/supabase/admin'
import type { Database, Json } from '@/lib/supabase/database.types'
import { asDbPatch } from '@/lib/supabase/as-db-patch'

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
import { casoAbPorCodigo } from '@/lib/fixtures/ab-casos-cegos'
import { parseNotas } from '@/lib/admin/ab-cego'
import { montarDocxPeticao } from '@/lib/montar-docx-peticao'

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

export async function POST(req: Request) {
  try {
    const g = await gate()
    if (!g.ok) return g.response

    const body = await req.json()
    const casoCodigo = String(body.casoCodigo || '').trim()
    const casoFixto = casoCodigo ? casoAbPorCodigo(casoCodigo) : undefined
    const formData = (body.formData && typeof body.formData === 'object'
      ? body.formData
      : casoFixto?.formData || {}) as Record<string, unknown>
    const clientId = body.clientId || null
    const sessaoId = body.sessaoId ? String(body.sessaoId) : null
    const casoRotulo =
      String(body.casoRotulo || casoFixto?.rotulo || '').trim() || null
    const lawyerId = g.user.id

    if (!Object.keys(formData).length) {
      return Response.json(
        { error: 'formData ou casoCodigo obrigatório' },
        { status: 400 },
      )
    }

    const { data: lawyer } = await admin()
      .from('lawyers')
      .select('*')
      .eq('id', lawyerId)
      .maybeSingle()

    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })
    const formJson = JSON.stringify(formData)
    const promptParts = getSystemPromptParts(
      AGENT_SM_RURAL,
      lawyer,
      null,
      formData,
    )
    const systemBlocks = montarSystemComCache(promptParts)

    const [sonnet, hibrido] = await Promise.all([
      gerarPeticaoSmRural(anthropic, systemBlocks, formJson),
      gerarPeticaoHibridaSmRural(
        anthropic,
        varsHibridaDeForm(formData, (lawyer || {}) as Record<string, unknown>),
        formJson,
      ),
    ])

    const custoSonnet = estimarCustoBrl({
      modelo: MODELO_PRINCIPAL,
      inputTokens: sonnet.timing.inputTokens,
      outputTokens: sonnet.timing.outputTokens,
      cacheCreationTokens: sonnet.timing.cacheCreationTokens,
      cacheReadTokens: sonnet.timing.cacheReadTokens,
    })
    const custoHibrido = estimarCustoBrl({
      modelo: MODELO_PRINCIPAL,
      inputTokens: hibrido.timing.inputTokens,
      outputTokens: hibrido.timing.outputTokens,
      cacheCreationTokens: hibrido.timing.cacheCreationTokens,
      cacheReadTokens: hibrido.timing.cacheReadTokens,
    })

    // Embaralha A/B — UI mostra Versão 1 / Versão 2 sem revelar o modo
    const sonnetEhA = Math.random() < 0.5
    const versao_a = sonnetEhA ? 'sonnet' : 'hibrido'
    const versao_b = sonnetEhA ? 'hibrido' : 'sonnet'
    const texto_a = sonnetEhA ? sonnet.text : hibrido.text
    const texto_b = sonnetEhA ? hibrido.text : sonnet.text
    const tokens_a = sonnetEhA
      ? sonnet.timing.inputTokens + sonnet.timing.outputTokens
      : hibrido.timing.inputTokens + hibrido.timing.outputTokens
    const tokens_b = sonnetEhA
      ? hibrido.timing.inputTokens + hibrido.timing.outputTokens
      : sonnet.timing.inputTokens + sonnet.timing.outputTokens
    const custo_a_brl = sonnetEhA ? custoSonnet : custoHibrido
    const custo_b_brl = sonnetEhA ? custoHibrido : custoSonnet
    const tempo_a_ms = sonnetEhA
      ? sonnet.timing.totalIaMs
      : hibrido.timing.totalIaMs
    const tempo_b_ms = sonnetEhA
      ? hibrido.timing.totalIaMs
      : sonnet.timing.totalIaMs

    const { data: row, error } = await admin()
      .from('peticao_ab_avaliacoes')
      .insert({
        user_id: lawyerId,
        office_id: lawyer?.office_id || null,
        agent_type: AGENT_SM_RURAL,
        client_id: clientId,
        sessao_id: sessaoId,
        caso_codigo: casoCodigo || null,
        caso_rotulo: casoRotulo,
        versao_a,
        versao_b,
        texto_a,
        texto_b,
        tokens_a,
        tokens_b,
        custo_a_brl,
        custo_b_brl,
        tempo_a_ms,
        tempo_b_ms,
        form_data: formData as Json,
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
      inputTokens: sonnet.timing.inputTokens + hibrido.timing.inputTokens,
      outputTokens: sonnet.timing.outputTokens + hibrido.timing.outputTokens,
      cacheCreationTokens:
        sonnet.timing.cacheCreationTokens + hibrido.timing.cacheCreationTokens,
      cacheReadTokens:
        sonnet.timing.cacheReadTokens + hibrido.timing.cacheReadTokens,
      agentType: AGENT_SM_RURAL,
      meta: { ab: true, avaliacaoId: row?.id, sessaoId },
    })

    return Response.json({
      avaliacaoId: row?.id,
      casoCodigo: casoCodigo || null,
      casoRotulo,
      // Labels cegos — NÃO revela qual modo
      versao1: texto_a,
      versao2: texto_b,
      textoA: texto_a,
      textoB: texto_b,
    })
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Erro na comparação'
    return Response.json({ error: msg }, { status: 500 })
  }
}

/** Salva notas por critério (cego) ou voto legado A/B. */
export async function PATCH(req: Request) {
  try {
    const g = await gate()
    if (!g.ok) return g.response

    const body = await req.json()
    const id = String(body.avaliacaoId || '').trim()
    if (!id) {
      return Response.json({ error: 'avaliacaoId obrigatório' }, { status: 400 })
    }

    const comentario = String(body.comentario || '').trim() || null
    const update: Record<string, unknown> = {
      avaliado_em: new Date().toISOString(),
    }
    if (comentario !== null) update.comentario = comentario

    const notasA = parseNotas(body.notasVersao1 ?? body.notas_a)
    const notasB = parseNotas(body.notasVersao2 ?? body.notas_b)
    if (notasA && notasB) {
      update.notas_a = notasA
      update.notas_b = notasB
      // Voto derivado da média (compat com painel antigo)
      const media = (n: typeof notasA) =>
        (n.fundamentacao + n.fatos + n.pedidos + n.portugues + n.citacoes) / 5
      const ma = media(notasA)
      const mb = media(notasB)
      update.vencedor =
        Math.abs(ma - mb) < 0.05 ? 'iguais' : ma > mb ? 'A' : 'B'
    } else if (body.vencedor) {
      const vencedor = String(body.vencedor || '').trim()
      if (!['A', 'B', 'iguais'].includes(vencedor)) {
        return Response.json({ error: 'Dados inválidos' }, { status: 400 })
      }
      update.vencedor = vencedor
    } else {
      return Response.json(
        { error: 'Informe notasVersao1/notasVersao2 (0–10) ou vencedor' },
        { status: 400 },
      )
    }

    const { error } = await admin()
      .from('peticao_ab_avaliacoes')
      .update(asDbPatch<'peticao_ab_avaliacoes'>(update))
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

/** Exporta Versão 1 ou 2 em .docx (sem revelar o modo). */
export async function GET(req: Request) {
  try {
    const g = await gate()
    if (!g.ok) return g.response

    const url = new URL(req.url)
    const id = String(url.searchParams.get('avaliacaoId') || '').trim()
    const versao = String(url.searchParams.get('versao') || '1').trim()
    if (!id || !['1', '2', 'A', 'B'].includes(versao)) {
      return Response.json(
        { error: 'avaliacaoId e versao=1|2 obrigatórios' },
        { status: 400 },
      )
    }

    const { data: row, error } = await admin()
      .from('peticao_ab_avaliacoes')
      .select('texto_a, texto_b, caso_codigo, caso_rotulo, user_id')
      .eq('id', id)
      .maybeSingle()

    if (error || !row) {
      return Response.json({ error: 'Avaliação não encontrada' }, { status: 404 })
    }

    const { data: lawyer } = await admin()
      .from('lawyers')
      .select('*')
      .eq('id', g.user.id)
      .maybeSingle()

    const lado = versao === '2' || versao === 'B' ? 'b' : 'a'
    const text = lado === 'a' ? String(row.texto_a) : String(row.texto_b)
    const label = `Versao_${lado === 'a' ? '1' : '2'}`
    const caso = String(row.caso_codigo || 'caso')
    const buf = await montarDocxPeticao({
      text,
      adv: {
        name: lawyer?.name || 'Avaliador',
        oab_number: lawyer?.oab_number || '',
        oab_uf: lawyer?.oab_uf || '',
        cidade: lawyer?.cidade || '',
        estado: lawyer?.estado || lawyer?.oab_uf || '',
      },
      agentType: AGENT_SM_RURAL,
      nomeCliente: String(row.caso_rotulo || caso),
    })

    const fileName = `AB_${caso}_${label}.docx`
    return new Response(new Uint8Array(buf), {
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': `attachment; filename="${fileName}"`,
      },
    })
  } catch (e: unknown) {
    return Response.json(
      { error: e instanceof Error ? e.message : 'Erro no export' },
      { status: 500 },
    )
  }
}
