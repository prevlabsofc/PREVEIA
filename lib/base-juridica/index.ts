/**
 * Base jurídica verificada (F3-03 / F3-04).
 * Conteúdo é cadastrado por Super Admin — esta lib só consulta e verifica.
 */

import { createBrowserClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'
import { extrairCitacoes, type CitacaoEncontrada } from './deteccao'
import { chaveIdentificador } from './normalizar'
import {
  rowParaItem,
  type BaseJuridicaItem,
  type CitacaoVerificacao,
  type DecisaoCitacao,
} from './types'
import type { Database } from '@/lib/supabase/database.types'

export type { BaseJuridicaItem, CitacaoVerificacao, DecisaoCitacao, StatusBaseJuridica } from './types'
export type { CitacaoEncontrada, TipoBaseJuridica } from './deteccao'
export {
  TIPOS_BASE_JURIDICA,
  STATUS_BASE_JURIDICA,
  DIAS_ALERTA_REVISAO,
  itemPrecisaAtencao,
  rowParaItem,
} from './types'
export { extrairCitacoes, reconhecerCitacoesNoTexto } from './deteccao'
export { chaveIdentificador, normalizarIdentificador } from './normalizar'
export {
  parseCsvCarga,
  simularImportacao,
  prepararLinha,
  COLUNAS_CANONICAS,
} from './importar-csv'

type Client = SupabaseClient<Database>

function browserClient(): Client {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  )
}

function resolveClient(client?: Client): Client {
  return client ?? browserClient()
}

/** Busca itens por termo (identificador ou ementa). */
export async function buscarItens(
  termo: string,
  opts?: { status?: string | string[]; limit?: number; client?: Client },
): Promise<{ itens: BaseJuridicaItem[]; error: string | null }> {
  const client = resolveClient(opts?.client)
  const q = String(termo || '').trim()
  const limit = opts?.limit ?? 50

  try {
    let query = client
      .from('base_juridica_itens')
      .select('*')
      .order('identificador', { ascending: true })
      .limit(limit)

    if (opts?.status) {
      const statuses = Array.isArray(opts.status) ? opts.status : [opts.status]
      query = query.in('status', statuses)
    }

    if (q) {
      const { montarOr, escapePostgrestOrIlike } = await import(
        '@/lib/seguranca/postgrest-escape'
      )
      const like = `%${q.replace(/%/g, '').replace(/,/g, ' ')}%`
      query = query.or(
        montarOr(
          escapePostgrestOrIlike('identificador', like),
          escapePostgrestOrIlike('ementa', like),
        ),
      )
    }

    const { data, error } = await query
    if (error) {
      return { itens: [], error: error.message }
    }
    return {
      itens: (data || []).map((r) => rowParaItem(r as Record<string, unknown>)),
      error: null,
    }
  } catch (e) {
    return {
      itens: [],
      error: e instanceof Error ? e.message : 'erro ao buscar',
    }
  }
}

/** Obtém item pelo identificador (forma legível ou já normalizada). */
export async function obterPorIdentificador(
  id: string,
  opts?: { client?: Client },
): Promise<{ item: BaseJuridicaItem | null; error: string | null }> {
  const client = resolveClient(opts?.client)
  const chave = chaveIdentificador(id)
  if (!chave) return { item: null, error: null }

  try {
    const { data, error } = await client
      .from('base_juridica_itens')
      .select('*')
      .eq('identificador_norm', chave)
      .maybeSingle()

    if (error) return { item: null, error: error.message }
    if (!data) {
      // Fallback: match parcial por identificador legível
      const { data: alt, error: err2 } = await client
        .from('base_juridica_itens')
        .select('*')
        .ilike('identificador', id.trim())
        .limit(1)
        .maybeSingle()
      if (err2) return { item: null, error: err2.message }
      return {
        item: alt ? rowParaItem(alt as Record<string, unknown>) : null,
        error: null,
      }
    }
    return { item: rowParaItem(data as Record<string, unknown>), error: null }
  } catch (e) {
    return {
      item: null,
      error: e instanceof Error ? e.message : 'erro ao obter',
    }
  }
}

/** Lista itens com status vigente (opcionalmente filtrados por tipo). */
export async function itensVigentes(
  opts?: { tipo?: string; limit?: number; client?: Client },
): Promise<{ itens: BaseJuridicaItem[]; error: string | null }> {
  const client = resolveClient(opts?.client)
  const limit = opts?.limit ?? 500

  try {
    let query = client
      .from('base_juridica_itens')
      .select('*')
      .eq('status', 'vigente')
      .order('identificador', { ascending: true })
      .limit(limit)

    if (opts?.tipo) {
      query = query.eq('tipo', opts.tipo)
    }

    const { data, error } = await query
    if (error) return { itens: [], error: error.message }
    return {
      itens: (data || []).map((r) => rowParaItem(r as Record<string, unknown>)),
      error: null,
    }
  } catch (e) {
    return {
      itens: [],
      error: e instanceof Error ? e.message : 'erro ao listar vigentes',
    }
  }
}

/**
 * Detecta citações no texto e indica se existem na base como vigentes.
 */
export async function verificarCitacoes(
  texto: string,
  opts?: { client?: Client; vigentes?: BaseJuridicaItem[] },
): Promise<{
  citacoes: CitacaoVerificacao[]
  error: string | null
}> {
  const encontradas = extrairCitacoes(texto)
  if (encontradas.length === 0) {
    return { citacoes: [], error: null }
  }

  let vigentes = opts?.vigentes
  let error: string | null = null

  if (!vigentes) {
    const res = await itensVigentes({ client: opts?.client, limit: 2000 })
    vigentes = res.itens
    error = res.error
  }

  const porNorm = new Map<string, BaseJuridicaItem>()
  for (const item of vigentes || []) {
    porNorm.set(item.identificador_norm, item)
    // Também indexa sem espaços extras
    porNorm.set(chaveIdentificador(item.identificador), item)
  }

  const citacoes: CitacaoVerificacao[] = encontradas.map((c: CitacaoEncontrada) => {
    const item =
      porNorm.get(c.identificadorNorm) ||
      matchFlexivel(c.identificadorNorm, porNorm)
    return {
      texto: c.texto,
      index: c.index,
      length: c.length,
      tipo: c.tipo,
      identificador: c.identificador,
      identificadorNorm: c.identificadorNorm,
      verificada: Boolean(item),
      item: item || null,
    }
  })

  return { citacoes, error }
}

/** Match quando a chave da citação está contida (ou contém) a da base. */
function matchFlexivel(
  chave: string,
  mapa: Map<string, BaseJuridicaItem>,
): BaseJuridicaItem | null {
  for (const [k, item] of mapa) {
    if (!k || !chave) continue
    if (k === chave) return item
    // "lei 8213/1991 art 25" ⊂ "lei 8213/1991 art 25 ii" ou o inverso curto
    if (chave.length >= 8 && (k.includes(chave) || chave.includes(k))) {
      return item
    }
  }
  return null
}

/** Registra decisão do advogado sobre citação não verificada. */
export async function registrarDecisaoCitacao(opts: {
  documentId?: string | null
  citacao: string
  decisao: DecisaoCitacao
  userId: string
  substituicaoIdentificador?: string | null
  substituicaoItemId?: string | null
  client?: Client
}): Promise<{ ok: boolean; error: string | null }> {
  const client = resolveClient(opts.client)
  try {
    const { error } = await client.from('base_juridica_citacao_decisoes').insert({
      document_id: opts.documentId || null,
      citacao: opts.citacao,
      citacao_norm: chaveIdentificador(opts.citacao),
      decisao: opts.decisao,
      substituicao_identificador: opts.substituicaoIdentificador || null,
      substituicao_item_id: opts.substituicaoItemId || null,
      user_id: opts.userId,
    })
    if (error) return { ok: false, error: error.message }
    return { ok: true, error: null }
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : 'erro ao registrar decisão',
    }
  }
}
