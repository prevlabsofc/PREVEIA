/**
 * getFuncoesAtivas — office desliga para todos; user só pode esconder o que
 * o escritório deixou ligado. Cache em memória + evento marple:office-updated.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { FUNCOES_CATALOGO } from './funcoes'
import type { FuncoesAtivasMap, GetFuncoesAtivasResult, PersonalizacaoRow } from './tipos'
import { EVENTO_OFFICE_UPDATED, EVENTO_PERSONALIZACAO } from './tipos'

type CacheEntry = {
  at: number
  result: GetFuncoesAtivasResult
}

const CACHE_TTL_MS = 60_000
const cache = new Map<string, CacheEntry>()

function cacheKey(userId: string, officeId: string | null): string {
  return `${userId}:${officeId || '-'}`
}

function rowsParaMap(rows: PersonalizacaoRow[]): FuncoesAtivasMap {
  const out: FuncoesAtivasMap = {}
  for (const r of rows) {
    out[r.chave] = r.ativo !== false
  }
  return out
}

function mergeEfetivo(office: FuncoesAtivasMap, user: FuncoesAtivasMap): FuncoesAtivasMap {
  const efetivo: FuncoesAtivasMap = {}
  const chaves = new Set([
    ...FUNCOES_CATALOGO.map((f) => f.chave),
    ...Object.keys(office),
    ...Object.keys(user),
  ])
  for (const chave of chaves) {
    const def = FUNCOES_CATALOGO.find((f) => f.chave === chave)
    if (def?.locked) {
      efetivo[chave] = true
      continue
    }
    // Ausente no office = ligado
    const officeOn = office[chave] !== false
    if (!officeOn) {
      efetivo[chave] = false
      continue
    }
    // User só esconde
    efetivo[chave] = user[chave] !== false
  }
  return efetivo
}

export function isFuncaoAtiva(
  efetivo: FuncoesAtivasMap | null | undefined,
  chave: string,
): boolean {
  if (!efetivo) return true
  const def = FUNCOES_CATALOGO.find((f) => f.chave === chave)
  if (def?.locked) return true
  if (!(chave in efetivo)) return true
  return efetivo[chave] !== false
}

export function invalidarCacheFuncoes(userId?: string, officeId?: string | null): void {
  if (!userId) {
    cache.clear()
    return
  }
  cache.delete(cacheKey(userId, officeId ?? null))
}

export async function getFuncoesAtivas(
  supabase: SupabaseClient,
  opts: { userId: string; officeId?: string | null },
): Promise<GetFuncoesAtivasResult> {
  const officeId = opts.officeId ?? null
  const key = cacheKey(opts.userId, officeId)
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
    return hit.result
  }

  const officeRows: PersonalizacaoRow[] = []
  const userRows: PersonalizacaoRow[] = []

  if (officeId) {
    const { data } = await supabase
      .from('personalizacao')
      .select('id, escopo, office_id, user_id, chave, ativo, created_at, updated_at')
      .eq('escopo', 'office')
      .eq('office_id', officeId)
    if (data) officeRows.push(...(data as PersonalizacaoRow[]))
  }

  const { data: userData } = await supabase
    .from('personalizacao')
    .select('id, escopo, office_id, user_id, chave, ativo, created_at, updated_at')
    .eq('escopo', 'user')
    .eq('user_id', opts.userId)
  if (userData) userRows.push(...(userData as PersonalizacaoRow[]))

  const office = rowsParaMap(officeRows)
  const user = rowsParaMap(userRows)
  const result: GetFuncoesAtivasResult = {
    officeId,
    userId: opts.userId,
    office,
    user,
    efetivo: mergeEfetivo(office, user),
  }
  cache.set(key, { at: Date.now(), result })
  return result
}

/** Dispara no browser após salvar personalização. */
export function emitirPersonalizacaoAtualizada(detail?: unknown): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(EVENTO_PERSONALIZACAO, { detail }))
  window.dispatchEvent(new CustomEvent(EVENTO_OFFICE_UPDATED, { detail }))
}
