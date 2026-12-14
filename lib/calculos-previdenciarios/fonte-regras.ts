/**
 * Carrega valores/regras numéricos de base_juridica_parametros.
 * Nunca extrair número de ementa/texto. Salário mínimo: lib/legal/salario-minimo.json.
 */

import { createBrowserClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'
import { getSalarioMinimo } from '@/lib/salario-minimo'
import type { Database } from '@/lib/supabase/database.types'
import { CHAVES_CALCULO, type MapaValoresRegras } from './tipos'

type Client = SupabaseClient<Database>

function resolveClient(client?: Client): Client | null {
  if (client) return client
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return null
  return createBrowserClient<Database>(url, key)
}

type ParametroRow = {
  chave: string
  sexo: string | null
  valor_numerico: number | string
  vigencia_inicio: string | null
  vigencia_fim: string | null
  status: string
}

function isoData(d?: Date | string | null): string {
  if (d == null || d === '') {
    return new Date().toISOString().slice(0, 10)
  }
  if (d instanceof Date) {
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
  }
  const s = String(d).trim()
  const iso = /^(\d{4}-\d{2}-\d{2})/.exec(s)
  if (iso) return iso[1]
  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s)
  if (br) {
    return `${br[3]}-${br[2].padStart(2, '0')}-${br[1].padStart(2, '0')}`
  }
  return new Date().toISOString().slice(0, 10)
}

function vigenteNaData(
  row: Pick<ParametroRow, 'vigencia_inicio' | 'vigencia_fim'>,
  data: string,
): boolean {
  if (row.vigencia_inicio && row.vigencia_inicio > data) return false
  if (row.vigencia_fim && row.vigencia_fim < data) return false
  return true
}

function sexoCompativel(
  rowSexo: string | null | undefined,
  sexoCaso: string | null | undefined,
): boolean {
  if (!rowSexo) return true
  if (!sexoCaso) return true
  const s = sexoCaso.trim().toUpperCase()
  if (s !== 'M' && s !== 'F') return true
  return rowSexo.toUpperCase() === s
}

function normalizarChave(chave: string): string {
  const k = chave.trim()
  if (k.startsWith('valor.') || k.startsWith('regra.')) return k
  return k
}

/**
 * Monta mapa a partir de linhas de parâmetros já filtradas por vigência/sexo.
 * Preferência: linha com sexo específico sobre linha sem sexo (mesma chave).
 */
export function mapaDeParametros(
  rows: ParametroRow[],
  opts?: { dataCaso?: string | Date | null; sexo?: string | null },
): MapaValoresRegras {
  const data = isoData(opts?.dataCaso)
  const genericos: Record<string, number> = {}
  const especificos: Record<string, number> = {}

  for (const row of rows) {
    if (!vigenteNaData(row, data)) continue
    if (!sexoCompativel(row.sexo, opts?.sexo)) continue
    const chave = normalizarChave(String(row.chave || ''))
    if (!chave) continue
    const n = Number(row.valor_numerico)
    if (!Number.isFinite(n)) continue
    if (row.sexo) {
      especificos[chave] = n
    } else {
      genericos[chave] = n
    }
  }

  return { ...genericos, ...especificos }
}

/**
 * @deprecated Não usar — números vêm de base_juridica_parametros, não de ementa.
 * Mantido só para compatibilidade de export; sempre retorna {}.
 */
export function mapaDeItens(_itens: unknown[]): MapaValoresRegras {
  return {}
}

/**
 * Consulta base_juridica_parametros pela data do caso (e sexo, se houver).
 * Injeta salário mínimo a partir de salario-minimo.json.
 * Se a tabela ainda não existir, retorna erro pedindo revisão/migration.
 */
export async function carregarValoresRegras(opts?: {
  client?: Client
  dataCaso?: string | Date | null
  sexo?: string | null
}): Promise<{ mapa: MapaValoresRegras; error: string | null }> {
  const data = isoData(opts?.dataCaso)
  const mapa: Record<string, number> = {
    [CHAVES_CALCULO.salarioMinimo]: getSalarioMinimo(opts?.dataCaso ?? data),
  }

  const client = resolveClient(opts?.client)
  if (!client) {
    return {
      mapa,
      error:
        'Cliente Supabase ausente — parâmetros numéricos não consultados. Revise a integração.',
    }
  }

  try {
    const { data: rows, error } = await client
      .from('base_juridica_parametros')
      .select(
        'chave, sexo, valor_numerico, vigencia_inicio, vigencia_fim, status',
      )
      .eq('status', 'vigente')
      .limit(2000)

    if (error) {
      return {
        mapa,
        error: `Parâmetros numéricos indisponíveis (${error.message}). Cadastre/revise base_juridica_parametros — não extrair número de ementa.`,
      }
    }

    const filtrados = ((rows || []) as ParametroRow[]).filter((r) =>
      vigenteNaData(r, data),
    )
    Object.assign(mapa, mapaDeParametros(filtrados, { dataCaso: data, sexo: opts?.sexo }))

    // valores_oficiais (monitor) — soft-fail
    try {
      const { data: oficiais } = await client
        .from('valores_oficiais')
        .select('chave, valor, status, vigencia_inicio')
        .in('status', ['vigente', 'agendado'])
        .limit(50)
      const hoje = new Date().toISOString().slice(0, 10)
      for (const row of oficiais || []) {
        if (row.status === 'agendado' && row.vigencia_inicio > hoje) continue
        const chave = String(row.chave || '')
        const n = Number(row.valor)
        if (!chave || !Number.isFinite(n)) continue
        // Salário mínimo continua vindo do JSON local (fonte canônica pedida).
        if (
          chave === 'salario_minimo' ||
          chave === CHAVES_CALCULO.salarioMinimo
        ) {
          continue
        }
        const id =
          chave.startsWith('valor.') || chave.startsWith('regra.')
            ? chave
            : `valor.${chave}`
        mapa[id] = n
      }
    } catch {
      /* soft-fail */
    }

    return { mapa, error: null }
  } catch (e) {
    return {
      mapa,
      error:
        e instanceof Error
          ? `Parâmetros numéricos: ${e.message}. Revise base_juridica_parametros.`
          : 'Parâmetros numéricos indisponíveis. Revise base_juridica_parametros.',
    }
  }
}

/**
 * Busca um parâmetro numérico na data/sexo do caso.
 * Lança erro claro se não encontrar — nunca faz fallback para ementa.
 */
export async function obterParametroNumerico(opts: {
  client: Client
  chave: string
  dataCaso?: string | Date | null
  sexo?: string | null
}): Promise<number> {
  const { mapa, error } = await carregarValoresRegras({
    client: opts.client,
    dataCaso: opts.dataCaso,
    sexo: opts.sexo,
  })
  const v = obterNumero(mapa, opts.chave)
  if (v == null) {
    throw new Error(
      `Parâmetro numérico ausente em base_juridica_parametros: "${opts.chave}"` +
        (error ? ` (${error})` : '') +
        '. Cadastre o valor estruturado e revise a vigência — não usar ementa.',
    )
  }
  return v
}

export function obterNumero(
  mapa: MapaValoresRegras,
  chave: string,
): number | null {
  const v = mapa[chave]
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

export function exigirNumero(
  mapa: MapaValoresRegras,
  chave: string,
  contexto: string,
): number {
  const v = obterNumero(mapa, chave)
  if (v == null) {
    throw new Error(
      `Parâmetro numérico ausente em base_juridica_parametros: "${chave}" (${contexto}). Cadastre/revise o valor estruturado — não extrair de ementa.`,
    )
  }
  return v
}
