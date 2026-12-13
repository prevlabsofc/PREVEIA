/**
 * Carrega valores/regras da base jurídica vigente (tipo "valor").
 * Regras usam identificador com prefixo `regra.`; valores `valor.`.
 * Nunca hardcodar carências/idades/salário/teto no código de cálculo.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { itensVigentes, type BaseJuridicaItem } from '@/lib/base-juridica'
import type { Database } from '@/lib/supabase/database.types'
import type { MapaValoresRegras } from './tipos'

type Client = SupabaseClient<Database>

function parseNumeroEmenta(item: BaseJuridicaItem): number | null {
  const candidatos = [item.ementa, item.observacoes, item.identificador]
  for (const raw of candidatos) {
    if (!raw) continue
    // "R$ 1.518,00" | "1518" | "180 meses" | "idade 65"
    const dinheiro = /([\d.]+,\d{2})/.exec(raw)
    if (dinheiro) {
      const n = Number(dinheiro[1].replace(/\./g, '').replace(',', '.'))
      if (Number.isFinite(n)) return n
    }
    const inteiro = /(?:^|[^\d])(\d{1,4})(?:[^\d]|$)/.exec(raw)
    if (inteiro) {
      const n = Number(inteiro[1])
      if (Number.isFinite(n)) return n
    }
  }
  return null
}

function chaveDoItem(item: BaseJuridicaItem): string {
  const id = item.identificador.trim().toLowerCase().replace(/\s+/g, '_')
  if (id.startsWith('valor.') || id.startsWith('regra.')) return id
  // Fallback: usa identificador_norm com prefixo valor.
  const norm = item.identificador_norm || id
  if (norm.startsWith('valor.') || norm.startsWith('regra.')) return norm
  return `valor.${norm}`
}

export function mapaDeItens(itens: BaseJuridicaItem[]): MapaValoresRegras {
  const out: Record<string, number> = {}
  for (const item of itens) {
    // Base K: tipo "valor" cobre números e regras numéricas (identificador regra.*).
    if (item.tipo !== 'valor') continue
    const n = parseNumeroEmenta(item)
    if (n == null) continue
    out[chaveDoItem(item)] = n
  }
  return out
}

/**
 * Busca itens vigentes tipo "valor" na base jurídica.
 * Regras numéricas (carência, idade) devem estar cadastradas como valor
 * com identificador `regra.*` (ver TIPOS da base — não há tipo "regra" separado).
 * Sobrescreve com `valores_oficiais` quando existirem (monitor de fontes).
 */
export async function carregarValoresRegras(opts?: {
  client?: Client
}): Promise<{ mapa: MapaValoresRegras; error: string | null }> {
  const res = await itensVigentes({
    tipo: 'valor',
    limit: 500,
    client: opts?.client,
  })
  if (res.error) {
    return { mapa: {}, error: res.error }
  }
  const mapa: Record<string, number> = { ...mapaDeItens(res.itens) }

  try {
    const client = opts?.client
    if (client) {
      const { data } = await client
        .from('valores_oficiais')
        .select('chave, valor, status, vigencia_inicio')
        .in('status', ['vigente', 'agendado'])
        .limit(50)
      const hoje = new Date().toISOString().slice(0, 10)
      for (const row of data || []) {
        if (row.status === 'agendado' && row.vigencia_inicio > hoje) continue
        const chave = String(row.chave || '')
        const n = Number(row.valor)
        if (!chave || !Number.isFinite(n)) continue
        const id =
          chave.startsWith('valor.') || chave.startsWith('regra.')
            ? chave
            : `valor.${chave}`
        mapa[id] = n
      }
    }
  } catch {
    /* soft-fail se migration ainda não aplicada */
  }

  return { mapa, error: null }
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
      `Regra/valor ausente na base jurídica vigente: "${chave}" (${contexto}). Cadastre o item tipo valor.`,
    )
  }
  return v
}
