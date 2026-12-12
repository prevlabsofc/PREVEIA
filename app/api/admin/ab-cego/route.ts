/**
 * Admin — orquestra sessão A/B às cegas (F3-08): iniciar, listar, concluir, relatório.
 */

import { createAdminClient } from '@/lib/supabase/admin'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { requireSuperAdmin } from '@/lib/auth/super-admin'
import type { Database } from '@/lib/supabase/database.types'
import { CASOS_AB_CEGOS } from '@/lib/fixtures/ab-casos-cegos'
import {
  montarRelatorioAb,
  type AvaliacaoAbRow,
} from '@/lib/admin/ab-cego'
import { atualizarQaGate } from '@/lib/admin/qa-gate'
import { AGENT_SM_RURAL } from '@/lib/peticao-sm-rural'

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

export async function GET(req: Request) {
  const g = await gate()
  if (!g.ok) return g.response

  const url = new URL(req.url)
  const sessaoId = String(url.searchParams.get('sessaoId') || '').trim()

  if (!sessaoId) {
    const { data: sessoes } = await admin()
      .from('peticao_ab_sessoes')
      .select(
        'id, status, casos_codigos, criterio_aceite_ok, mensagem_aceite, created_at, concluida_em, media_sonnet, media_hibrido, custo_medio_sonnet, custo_medio_hibrido, tempo_medio_sonnet_ms, tempo_medio_hibrido_ms',
      )
      .order('created_at', { ascending: false })
      .limit(20)

    return Response.json({
      casosDisponiveis: CASOS_AB_CEGOS.map((c) => ({
        codigo: c.codigo,
        rotulo: c.rotulo,
      })),
      sessoes: sessoes || [],
    })
  }

  const { data: sessao, error: sErr } = await admin()
    .from('peticao_ab_sessoes')
    .select('*')
    .eq('id', sessaoId)
    .maybeSingle()

  if (sErr || !sessao) {
    return Response.json({ error: 'Sessão não encontrada' }, { status: 404 })
  }

  const { data: avalicoes } = await admin()
    .from('peticao_ab_avaliacoes')
    .select(
      'id, caso_codigo, caso_rotulo, texto_a, texto_b, notas_a, notas_b, comentario, versao_a, versao_b, custo_a_brl, custo_b_brl, tempo_a_ms, tempo_b_ms, avaliado_em, created_at',
    )
    .eq('sessao_id', sessaoId)
    .order('created_at', { ascending: true })

  const rows = (avalicoes || []) as AvaliacaoAbRow[]
  const relatorio = montarRelatorioAb(rows)

  // UI cega: não expõe versao_a/versao_b até a sessão estar concluída
  const cegas = (avalicoes || []).map((a) => ({
    id: a.id,
    casoCodigo: a.caso_codigo,
    casoRotulo: a.caso_rotulo,
    textoVersao1: a.texto_a,
    textoVersao2: a.texto_b,
    notasVersao1: a.notas_a,
    notasVersao2: a.notas_b,
    comentario: a.comentario,
    avaliadoEm: a.avaliado_em,
    createdAt: a.created_at,
    // Só após concluir revela o mapeamento
    revelacao:
      sessao.status === 'concluida'
        ? { versao1: a.versao_a, versao2: a.versao_b }
        : null,
  }))

  return Response.json({
    sessao,
    avaliacoes: cegas,
    relatorio,
    criterioAceite:
      'Híbrido >= Sonnet em todos os critérios (100% da qualidade). Se ficar abaixo → não ativar.',
  })
}

export async function POST(req: Request) {
  const g = await gate()
  if (!g.ok) return g.response

  const body = await req.json()
  const acao = String(body.acao || 'iniciar').trim()

  if (acao === 'iniciar') {
    const codigosRaw = Array.isArray(body.casosCodigos)
      ? body.casosCodigos.map(String)
      : CASOS_AB_CEGOS.map((c) => c.codigo)
    const codigos = codigosRaw.slice(0, 10)
    if (codigos.length < 1) {
      return Response.json({ error: 'Selecione ao menos 1 caso' }, { status: 400 })
    }

    const { data: lawyer } = await admin()
      .from('lawyers')
      .select('office_id')
      .eq('id', g.user.id)
      .maybeSingle()

    const { data: sessao, error } = await admin()
      .from('peticao_ab_sessoes')
      .insert({
        user_id: g.user.id,
        office_id: lawyer?.office_id || null,
        status: 'em_andamento',
        agent_type: AGENT_SM_RURAL,
        casos_codigos: codigos,
      })
      .select('*')
      .maybeSingle()

    if (error) {
      return Response.json({ error: error.message }, { status: 500 })
    }

    const casos = CASOS_AB_CEGOS.filter((c) => codigos.includes(c.codigo))

    return Response.json({
      sessao,
      casos: casos.map((c) => ({
        codigo: c.codigo,
        rotulo: c.rotulo,
        formData: c.formData,
      })),
    })
  }

  if (acao === 'concluir') {
    const sessaoId = String(body.sessaoId || '').trim()
    if (!sessaoId) {
      return Response.json({ error: 'sessaoId obrigatório' }, { status: 400 })
    }

    const { data: avalicoes } = await admin()
      .from('peticao_ab_avaliacoes')
      .select(
        'versao_a, versao_b, notas_a, notas_b, custo_a_brl, custo_b_brl, tempo_a_ms, tempo_b_ms, avaliado_em',
      )
      .eq('sessao_id', sessaoId)

    const relatorio = montarRelatorioAb((avalicoes || []) as AvaliacaoAbRow[])

    const { data: sessao, error } = await admin()
      .from('peticao_ab_sessoes')
      .update({
        status: 'concluida',
        concluida_em: new Date().toISOString(),
        media_sonnet: relatorio.sonnet.mediaPorCriterio,
        media_hibrido: relatorio.hibrido.mediaPorCriterio,
        custo_medio_sonnet: relatorio.sonnet.custoMedio,
        custo_medio_hibrido: relatorio.hibrido.custoMedio,
        tempo_medio_sonnet_ms: relatorio.sonnet.tempoMedioMs,
        tempo_medio_hibrido_ms: relatorio.hibrido.tempoMedioMs,
        criterio_aceite_ok: relatorio.criterioAceiteOk,
        mensagem_aceite: relatorio.mensagemAceite,
      })
      .eq('id', sessaoId)
      .select('*')
      .maybeSingle()

    if (error) {
      return Response.json({ error: error.message }, { status: 500 })
    }

    const gateRow = await atualizarQaGate({
      ab_aceite_ok: relatorio.criterioAceiteOk,
      ab_sessao_id: sessaoId,
      updated_by: g.user.id,
    })

    return Response.json({
      sessao,
      relatorio,
      gate: gateRow,
      ativar: relatorio.criterioAceiteOk
        ? 'Critério A/B OK — ainda precisa da regressão para ativar a flag.'
        : 'Não ativar — Híbrido abaixo de Sonnet em um ou mais critérios.',
    })
  }

  return Response.json({ error: 'acao inválida' }, { status: 400 })
}
