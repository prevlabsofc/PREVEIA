/**
 * Busca/ranking do catálogo de fluxos (/gerar-peca → Fluxos).
 */

import {
  compararRankBusca,
  contemTodasPalavras,
  keysPorSinonimoBusca,
  rankBuscaTexto,
  type RankBusca,
} from '@/lib/busca-texto'
import {
  GRUPOS_AGENTES,
  type AgenteCatalogItem,
  type GrupoAgentesDef,
} from '@/lib/agentes/catalogo'

export type AgenteBuscaHit = {
  grupo: GrupoAgentesDef
  agente: AgenteCatalogItem
  rank: RankBusca
}

export function filtrarAgentesCatalogo(
  query: string,
  opts?: {
    /** ids de grupo permitidos; null = todos */
    gruposIds?: number[] | null
    catalogo?: GrupoAgentesDef[]
  },
): AgenteBuscaHit[] {
  const catalogo = opts?.catalogo ?? GRUPOS_AGENTES
  const gruposIds = opts?.gruposIds ?? null
  const q = query.trim()
  const sinonimoKeys = new Set(q ? keysPorSinonimoBusca(q) : [])

  const hits: AgenteBuscaHit[] = []
  let ordem = 0

  for (const grupo of catalogo) {
    if (gruposIds && !gruposIds.includes(grupo.id)) continue
    for (const agente of grupo.agentes) {
      const secundarios = [agente.desc, grupo.label, ...agente.tags]
      if (!q) {
        hits.push({
          grupo,
          agente,
          rank: { faixa: 0, posicao: ordem++ },
        })
        continue
      }
      const porTexto = contemTodasPalavras(
        [agente.nome, ...secundarios],
        q,
      )
      const porSinonimo = sinonimoKeys.has(agente.key)
      if (!porTexto && !porSinonimo) continue
      const rank =
        rankBuscaTexto(q, agente.nome, secundarios) ??
        ({ faixa: 2, posicao: 9999 } satisfies RankBusca)
      hits.push({ grupo, agente, rank })
    }
  }

  if (q) {
    hits.sort(
      (a, b) =>
        compararRankBusca(a.rank, b.rank) ||
        a.agente.nome.localeCompare(b.agente.nome, 'pt-BR'),
    )
  }
  return hits
}

/** Reagrupa hits ordenados preservando a ordem global do ranking. */
export function agruparHitsPorGrupo(
  hits: AgenteBuscaHit[],
): Array<GrupoAgentesDef & { agentes: AgenteCatalogItem[] }> {
  const ordemGrupos: number[] = []
  const mapa = new Map<number, AgenteCatalogItem[]>()
  const meta = new Map<number, GrupoAgentesDef>()

  for (const h of hits) {
    if (!mapa.has(h.grupo.id)) {
      ordemGrupos.push(h.grupo.id)
      mapa.set(h.grupo.id, [])
      meta.set(h.grupo.id, h.grupo)
    }
    mapa.get(h.grupo.id)!.push(h.agente)
  }

  return ordemGrupos.map((id) => {
    const g = meta.get(id)!
    return { ...g, agentes: mapa.get(id)! }
  })
}
