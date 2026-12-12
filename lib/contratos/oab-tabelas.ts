/**
 * Tipos e helpers da tabela de honorários da OAB por seccional (UF).
 */

export const UFS_BRASIL = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA',
  'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN',
  'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const

export type UfBrasil = (typeof UFS_BRASIL)[number]

/** Dias para considerar a cache válida antes de reconsultar o site. */
export const OAB_TABELA_REVALIDAR_DIAS = 30

export type OabItemAmbito = 'judicial' | 'administrativo' | 'ambos' | string

export type OabTabelaItem = {
  nome: string
  ambito?: OabItemAmbito
  /** Valor mínimo recomendado em reais (quando aplicável). */
  valor_minimo?: number | null
  /** Percentual mínimo recomendado (ex.: 20). */
  percentual_minimo?: number | null
  codigo?: string | null
  observacao?: string | null
}

export type OabTabela = {
  id: string
  uf: string
  ano: number
  nome: string | null
  itens: OabTabelaItem[]
  fonte_url: string | null
  consultado_em: string
  verificado_por: string | null
  atualizado_em?: string
  meta?: Record<string, unknown> | null
}

/** Links oficiais conhecidos / páginas de honorários por seccional (ponto de partida). */
export const OAB_FONTES_OFICIAIS: Record<string, string> = {
  AC: 'https://www.oabac.org.br/',
  AL: 'https://www.oab-al.org.br/',
  AP: 'https://www.oabap.org.br/',
  AM: 'https://www.oabam.org.br/',
  BA: 'https://www.oab-ba.org.br/',
  CE: 'https://www.oabce.org.br/',
  DF: 'https://www.oabdf.org.br/',
  ES: 'https://www.oabes.org.br/',
  GO: 'https://www.oabgo.org.br/',
  MA: 'https://www.oabma.org.br/',
  MT: 'https://www.oabmt.org.br/',
  MS: 'https://www.oabms.org.br/',
  MG: 'https://www.oabmg.org.br/',
  PA: 'https://www.oabpa.org.br/',
  PB: 'https://www.oabpb.org.br/',
  PR: 'https://www.oabpr.org.br/',
  PE: 'https://www.oabpe.org.br/',
  PI: 'https://www.oabpi.org.br/',
  RJ: 'https://www.oabrj.org.br/',
  RN: 'https://www.oabrn.org.br/',
  RS: 'https://www.oabrs.org.br/',
  RO: 'https://www.oabro.org.br/',
  RR: 'https://www.oabrr.org.br/',
  SC: 'https://www.oab-sc.org.br/',
  SP: 'https://www.oabsp.org.br/',
  SE: 'https://www.oabsergipe.org.br/',
  TO: 'https://www.oabto.org.br/',
}

export function fonteOficialUf(uf: string): string {
  const u = uf.toUpperCase()
  return OAB_FONTES_OFICIAIS[u] || `https://www.oab.org.br/`
}

export function cacheOabExpirada(
  consultadoEm: string | null | undefined,
  agora = new Date(),
): boolean {
  if (!consultadoEm) return true
  const t = new Date(consultadoEm).getTime()
  if (!Number.isFinite(t)) return true
  const limiteMs = OAB_TABELA_REVALIDAR_DIAS * 24 * 60 * 60 * 1000
  return agora.getTime() - t > limiteMs
}

export function mensagemFalhaConsultaOab(uf: string): string {
  return `Não consegui consultar a tabela da OAB/${uf.toUpperCase()} agora`
}

export function avisoAbaixoTabelaOab(uf: string): string {
  return `Abaixo da tabela da OAB/${uf.toUpperCase()} — Código de Ética, art. 48 §6º`
}

/** Menor percentual mínimo entre itens previdenciários (quando houver). */
export function percentualMinimoTabela(itens: OabTabelaItem[]): number | null {
  const vals = (itens || [])
    .map((i) =>
      i.percentual_minimo != null ? Number(i.percentual_minimo) : NaN,
    )
    .filter((n) => Number.isFinite(n) && n > 0)
  if (!vals.length) return null
  return Math.min(...vals)
}

/** Menor valor mínimo em R$ entre itens (quando houver). */
export function valorMinimoTabela(itens: OabTabelaItem[]): number | null {
  const vals = (itens || [])
    .map((i) => (i.valor_minimo != null ? Number(i.valor_minimo) : NaN))
    .filter((n) => Number.isFinite(n) && n > 0)
  if (!vals.length) return null
  return Math.min(...vals)
}

export function resumirItensPrevidenciarios(itens: OabTabelaItem[]): string {
  if (!itens?.length) return 'Nenhum item previdenciário extraído.'
  return itens
    .slice(0, 12)
    .map((i) => {
      const partes = [i.nome]
      if (i.ambito) partes.push(`(${i.ambito})`)
      if (i.percentual_minimo != null) partes.push(`mín. ${i.percentual_minimo}%`)
      if (i.valor_minimo != null) {
        partes.push(
          `mín. R$ ${Number(i.valor_minimo).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
        )
      }
      return `• ${partes.join(' — ')}`
    })
    .join('\n')
}

export function parseItensJson(raw: unknown): OabTabelaItem[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((x) => {
      if (!x || typeof x !== 'object') return null
      const o = x as Record<string, unknown>
      const nome = String(o.nome || o.name || '').trim()
      if (!nome) return null
      return {
        nome,
        ambito: o.ambito != null ? String(o.ambito) : undefined,
        valor_minimo:
          o.valor_minimo != null && o.valor_minimo !== ''
            ? Number(o.valor_minimo)
            : null,
        percentual_minimo:
          o.percentual_minimo != null && o.percentual_minimo !== ''
            ? Number(o.percentual_minimo)
            : null,
        codigo: o.codigo != null ? String(o.codigo) : null,
        observacao: o.observacao != null ? String(o.observacao) : null,
      } satisfies OabTabelaItem
    })
    .filter(Boolean) as OabTabelaItem[]
}

export function rowParaOabTabela(row: Record<string, unknown>): OabTabela {
  return {
    id: String(row.id),
    uf: String(row.uf || '').toUpperCase(),
    ano: Number(row.ano) || new Date().getFullYear(),
    nome: row.nome != null ? String(row.nome) : null,
    itens: parseItensJson(row.itens),
    fonte_url: row.fonte_url != null ? String(row.fonte_url) : null,
    consultado_em: String(row.consultado_em || new Date().toISOString()),
    verificado_por: row.verificado_por != null ? String(row.verificado_por) : null,
    atualizado_em: row.atualizado_em != null ? String(row.atualizado_em) : undefined,
    meta: (row.meta as Record<string, unknown>) || null,
  }
}
