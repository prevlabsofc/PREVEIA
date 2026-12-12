/**
 * Busca FAQ antes de chamar o modelo.
 * Só retorna match se similaridade ≥ limiar configurável.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { FAQ_RPC_LIMIAR_PREFILTRO, limiarSimilaridadeFaq } from './config'
import { scoreTextual } from './score'
import {
  faqElegivelParaChat,
  rowParaFaq,
  type FaqMatch,
  type IaFaqItem,
} from './types'

type Client = SupabaseClient<Database>

type RpcRow = {
  id: string
  pergunta_canonica: string
  resposta_revisada: string
  fonte_item_id: string | null
  status: string
  validade_ate: string | null
  revisado_em: string | null
  usos_count: number
  similaridade: number
}

async function fontesRevogadas(
  client: Client,
  ids: string[],
): Promise<Set<string>> {
  const unicos = [...new Set(ids.filter(Boolean))]
  if (!unicos.length) return new Set()
  const { data, error } = await client
    .from('base_juridica_itens')
    .select('id, status, vigencia_fim')
    .in('id', unicos)
  if (error || !data) return new Set()
  const hoje = new Date()
  const ruins = new Set<string>()
  for (const row of data) {
    const id = String(row.id)
    const status = String(row.status || '')
    if (status === 'revogado' || status === 'rascunho') {
      ruins.add(id)
      continue
    }
    if (row.vigencia_fim) {
      const fim = new Date(String(row.vigencia_fim) + 'T23:59:59')
      if (fim.getTime() < hoje.getTime()) ruins.add(id)
    }
  }
  return ruins
}

async function listarVigentesFallback(client: Client): Promise<IaFaqItem[]> {
  const { data, error } = await client
    .from('ia_faq')
    .select('*')
    .eq('status', 'vigente')
    .not('revisado_em', 'is', null)
    .order('usos_count', { ascending: false })
    .limit(200)
  if (error || !data) return []
  return data
    .map((r) => rowParaFaq(r as Record<string, unknown>))
    .filter((f) => faqElegivelParaChat(f))
}

/**
 * Tenta a melhor FAQ para a pergunta. Null se abaixo do limiar ou inelegível.
 */
export async function buscarFaqParaPergunta(opts: {
  pergunta: string
  client: Client
  limiar?: number
}): Promise<FaqMatch | null> {
  const pergunta = opts.pergunta.trim()
  if (!pergunta) return null
  const limiar = opts.limiar ?? limiarSimilaridadeFaq()
  const client = opts.client

  let candidatos: Array<{
    id: string
    pergunta_canonica: string
    resposta_revisada: string
    fonte_item_id: string | null
    usos_count: number
    variacoes?: string[]
    texto_busca?: string
    scoreRpc?: number
  }> = []

  const { data: rpcData, error: rpcError } = await client.rpc(
    'ia_faq_buscar_similares',
    {
      p_query: pergunta,
      p_limiar: FAQ_RPC_LIMIAR_PREFILTRO,
      p_limite: 8,
    },
  )

  if (!rpcError && Array.isArray(rpcData) && rpcData.length) {
    const rpcRows = rpcData as RpcRow[]
    const ids = rpcRows.map((r) => r.id)
    const { data: fullRows } = await client
      .from('ia_faq')
      .select('*')
      .in('id', ids)
    const byId = new Map(
      (fullRows || []).map((r) => {
        const item = rowParaFaq(r as Record<string, unknown>)
        return [item.id, item] as const
      }),
    )
    candidatos = rpcRows.map((r) => {
      const full = byId.get(r.id)
      return {
        id: r.id,
        pergunta_canonica: full?.pergunta_canonica || r.pergunta_canonica,
        resposta_revisada: full?.resposta_revisada || r.resposta_revisada,
        fonte_item_id: full?.fonte_item_id ?? r.fonte_item_id,
        usos_count: full?.usos_count ?? r.usos_count ?? 0,
        variacoes: full?.variacoes,
        texto_busca: full?.texto_busca,
        scoreRpc: Number(r.similaridade) || 0,
      }
    })
  } else {
    const lista = await listarVigentesFallback(client)
    candidatos = lista.map((f) => ({
      id: f.id,
      pergunta_canonica: f.pergunta_canonica,
      resposta_revisada: f.resposta_revisada,
      fonte_item_id: f.fonte_item_id,
      usos_count: f.usos_count,
      variacoes: f.variacoes,
      texto_busca: f.texto_busca,
    }))
  }

  if (!candidatos.length) return null

  const ruins = await fontesRevogadas(
    client,
    candidatos.map((c) => c.fonte_item_id).filter((x): x is string => !!x),
  )

  let melhor: FaqMatch | null = null
  for (const c of candidatos) {
    if (c.fonte_item_id && ruins.has(c.fonte_item_id)) continue
    const appScore = scoreTextual(pergunta, {
      pergunta_canonica: c.pergunta_canonica,
      variacoes: c.variacoes,
      texto_busca: c.texto_busca,
    })
    // Conservador: com RPC + score local, exige o mínimo dos dois (evita falso positivo).
    const score =
      typeof c.scoreRpc === 'number' && c.scoreRpc > 0
        ? Math.min(c.scoreRpc, appScore)
        : appScore
    if (!Number.isFinite(score) || score < limiar) continue
    if (!melhor || score > melhor.similaridade) {
      melhor = {
        id: c.id,
        pergunta_canonica: c.pergunta_canonica,
        resposta_revisada: c.resposta_revisada,
        fonte_item_id: c.fonte_item_id,
        similaridade: score,
        usos_count: c.usos_count,
      }
    }
  }

  return melhor
}

export async function registrarUsoFaq(opts: {
  faqId: string
  client: Client
}): Promise<void> {
  try {
    await opts.client.rpc('ia_faq_registrar_uso', { p_faq_id: opts.faqId })
  } catch {
    /* não bloqueia o chat */
  }
}

/** Bloco de system dinâmico: Haiku ajusta a resposta revisada ao enunciado. */
export function blocoFaqParaPrompt(match: FaqMatch, perguntaUsuario: string): string {
  return [
    'BASE FAQ REVISADA (use como fundamento; AJUSTE ao que foi perguntado — não cole literalmente se o enunciado for diferente; nunca invente fatos de cliente):',
    `Pergunta canônica da FAQ: ${match.pergunta_canonica}`,
    `Pergunta atual do advogado: ${perguntaUsuario.slice(0, 2000)}`,
    `Similaridade estimada: ${match.similaridade.toFixed(3)}`,
    'Resposta revisada (base):',
    match.resposta_revisada.slice(0, 8000),
  ].join('\n')
}
