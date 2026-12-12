/**
 * Base jurídica vigente para varredura/enfileiramento de correções de modelos.
 *
 * Preferência: `lib/base-juridica` (itens status=vigente).
 * Fallback: `lib/legal/referencias.ts` (REFERENCIAS_LEGAIS) se a tabela ainda
 * estiver vazia ou a migration K não aplicada.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { REFERENCIAS_LEGAIS } from '@/lib/legal/referencias'
import { itensVigentes, verificarCitacoes } from '@/lib/base-juridica'
import type { Database } from '@/lib/supabase/database.types'
import type { ItemBaseJuridica } from './tipos'

type Client = SupabaseClient<Database>

function doFallbackLegal(): ItemBaseJuridica[] {
  return REFERENCIAS_LEGAIS.map((r) => ({
    id: r.id,
    citacao: r.citacao,
    descricao: r.descricao,
    texto: r.texto,
  }))
}

function deBaseJuridica(
  itens: Array<{
    id: string
    identificador: string
    ementa: string | null
  }>,
): ItemBaseJuridica[] {
  return itens.map((i) => ({
    id: i.id,
    citacao: i.identificador,
    descricao: i.ementa || i.identificador,
    texto: i.ementa || '',
  }))
}

let cacheSync: ItemBaseJuridica[] | null = null

export function listarBaseVigenteSync(): ItemBaseJuridica[] {
  if (cacheSync) return cacheSync
  cacheSync = doFallbackLegal()
  return cacheSync
}

export async function carregarBaseVigente(
  client?: Client,
): Promise<ItemBaseJuridica[]> {
  const res = await itensVigentes({ client, limit: 2000 })
  if (!res.error && res.itens.length > 0) {
    const mapped = deBaseJuridica(res.itens)
    cacheSync = mapped
    return mapped
  }
  const fb = doFallbackLegal()
  cacheSync = fb
  return fb
}

/** Tenta casar um achado (motivo/problema/trecho) com um item da base. */
export function casarFonteComTexto(
  texto: string,
  base: ItemBaseJuridica[] = listarBaseVigenteSync(),
): ItemBaseJuridica | null {
  const t = texto.toLowerCase()
  if (!t.trim()) return null

  for (const item of base) {
    if (item.id && t.includes(item.id.toLowerCase())) return item
    if (item.citacao && t.includes(item.citacao.toLowerCase())) return item
  }

  const heuristicas: Array<{ re: RegExp; id: string }> = [
    { re: /8\.?213|lei de benef[ií]cios/i, id: 'lei-8213-art-71' },
    { re: /sal[aá]rio[- ]maternidade|art\.?\s*71/i, id: 'lei-8213-art-71' },
    { re: /segurado especial|art\.?\s*39/i, id: 'lei-8213-art-39-pu' },
    { re: /adi\s*2\.?11[01]|car[eê]ncia/i, id: 'stf-adi-2110-2111' },
    { re: /tema\s*533/i, id: 'stj-tema-533' },
    { re: /justi[cç]a gratuita|art\.?\s*5[ºo].*lxxiv|1\.?060/i, id: 'cf-art-5-lxxiv' },
    { re: /selic|ec\s*113/i, id: 'ec-113-art-3' },
    { re: /10\.?259|jef/i, id: 'lei-10259-art-17' },
    { re: /\bcpc\b|13\.?105/i, id: 'cpc-art-272-p5' },
  ]

  for (const h of heuristicas) {
    if (h.re.test(texto)) {
      const hit = base.find((b) => b.id === h.id)
      if (hit) return hit
    }
  }

  return null
}

/**
 * Detecta divergências: regras determinísticas + citações não vigentes na base.
 */
export async function acharDivergenciasNoTextoAsync(
  textoModelo: string,
  opts?: { client?: Client; base?: ItemBaseJuridica[] },
): Promise<
  Array<{
    trecho_atual: string
    trecho_sugerido: string
    motivo: string
    fonte: ItemBaseJuridica
  }>
> {
  const base = opts?.base || (await carregarBaseVigente(opts?.client))
  const out = acharDivergenciasDeterministicas(textoModelo, base)

  const ver = await verificarCitacoes(textoModelo, { client: opts?.client })
  for (const c of ver.citacoes) {
    if (c.verificada) continue
    const fonte: ItemBaseJuridica = c.item
      ? {
          id: c.item.id,
          citacao: c.item.identificador,
          descricao: c.item.ementa || c.item.identificador,
          texto: c.item.ementa || '',
        }
      : {
          id: c.identificadorNorm || c.identificador,
          citacao: c.identificador,
          descricao: 'Citação não encontrada como vigente na base jurídica',
          texto: '',
        }
    out.push({
      trecho_atual: c.texto.slice(0, 800),
      trecho_sugerido: c.texto,
      motivo:
        'Citação no modelo não está na base jurídica vigente — pode estar desatualizada ou incorreta.',
      fonte,
    })
  }

  const seen = new Set<string>()
  return out.filter((o) => {
    const k = o.trecho_atual.slice(0, 80)
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

/** Versão síncrona (regras locais) — usada quando não há client. */
export function acharDivergenciasNoTexto(
  textoModelo: string,
  base: ItemBaseJuridica[],
): Array<{
  trecho_atual: string
  trecho_sugerido: string
  motivo: string
  fonte: ItemBaseJuridica
}> {
  return acharDivergenciasDeterministicas(textoModelo, base)
}

function acharDivergenciasDeterministicas(
  textoModelo: string,
  base: ItemBaseJuridica[],
): Array<{
  trecho_atual: string
  trecho_sugerido: string
  motivo: string
  fonte: ItemBaseJuridica
}> {
  const out: Array<{
    trecho_atual: string
    trecho_sugerido: string
    motivo: string
    fonte: ItemBaseJuridica
  }> = []

  const regras: Array<{
    re: RegExp
    fonteId: string
    motivo: string
    sugerido: (m: RegExpMatchArray, fonte: ItemBaseJuridica) => string
  }> = [
    {
      re: /car[eê]ncia\s+de\s+10\s+meses[^.]{0,80}/gi,
      fonteId: 'stf-adi-2110-2111',
      motivo:
        'Exigência rígida de carência em SM rural pode estar desatualizada após ADIs 2.110/2.111 (STF, 2024).',
      sugerido: (_m, fonte) =>
        `Conforme ${fonte.citacao}: a proteção à maternidade no RGPS deve ser observada; a exigência rígida de carência como obstáculo não se sustenta da mesma forma após o julgamento.`,
    },
    {
      re: /lei\s+n[ºo°]?\s*8\.?666\/1993/gi,
      fonteId: 'lei-8213-art-71',
      motivo:
        'Citação da Lei 8.666/1993 (licitações) — revogada pela Lei 14.133/2021; verificar se cabe no modelo.',
      sugerido: (m) => m[0].replace(/8\.?666\/1993/i, '14.133/2021'),
    },
  ]

  for (const regra of regras) {
    const fonte =
      base.find((b) => b.id === regra.fonteId) ||
      base.find((b) => /adi|8\.?666|14\.?133/i.test(b.citacao))
    if (!fonte && regra.fonteId === 'stf-adi-2110-2111') {
      // Mantém fonte sintética do fallback legal se a base DB não tiver o item
      const fb = doFallbackLegal().find((b) => b.id === regra.fonteId)
      if (!fb) continue
      const matches = textoModelo.matchAll(regra.re)
      for (const m of matches) {
        const trecho = String(m[0] || '').trim()
        if (!trecho) continue
        out.push({
          trecho_atual: trecho.slice(0, 800),
          trecho_sugerido: regra.sugerido(m, fb).slice(0, 1200),
          motivo: regra.motivo,
          fonte: fb,
        })
      }
      continue
    }
    if (!fonte) continue
    const matches = textoModelo.matchAll(regra.re)
    for (const m of matches) {
      const trecho = String(m[0] || '').trim()
      if (!trecho) continue
      out.push({
        trecho_atual: trecho.slice(0, 800),
        trecho_sugerido: regra.sugerido(m, fonte).slice(0, 1200),
        motivo: regra.motivo,
        fonte,
      })
    }
  }

  return out
}
