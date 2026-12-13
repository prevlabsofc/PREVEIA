import type { TipoBaseJuridica } from './deteccao'

export type { TipoBaseJuridica }

export type StatusBaseJuridica = 'rascunho' | 'pendente' | 'vigente' | 'revogado'

export type BaseJuridicaItem = {
  id: string
  tipo: TipoBaseJuridica
  identificador: string
  identificador_norm: string
  ementa: string | null
  fonte_url: string | null
  vigencia_inicio: string | null
  vigencia_fim: string | null
  status: StatusBaseJuridica
  revisado_em: string | null
  revisado_por: string | null
  observacoes: string | null
  created_at: string
  updated_at: string
}

export type DecisaoCitacao = 'manter' | 'remover' | 'substituir'

export type CitacaoVerificacao = {
  texto: string
  index: number
  length: number
  tipo: TipoBaseJuridica
  identificador: string
  identificadorNorm: string
  /** Existe na base com status vigente. */
  verificada: boolean
  /** Item vigente correspondente, se houver. */
  item: BaseJuridicaItem | null
}

export const TIPOS_BASE_JURIDICA: TipoBaseJuridica[] = [
  'lei',
  'artigo',
  'sumula',
  'tema',
  'instrucao_normativa',
  'portaria',
  'valor',
]

export const STATUS_BASE_JURIDICA: StatusBaseJuridica[] = [
  'rascunho',
  'pendente',
  'vigente',
  'revogado',
]

export const DIAS_ALERTA_REVISAO = 30

export function rowParaItem(row: Record<string, unknown>): BaseJuridicaItem {
  return {
    id: String(row.id),
    tipo: row.tipo as TipoBaseJuridica,
    identificador: String(row.identificador || ''),
    identificador_norm: String(row.identificador_norm || ''),
    ementa: row.ementa != null ? String(row.ementa) : null,
    fonte_url: row.fonte_url != null ? String(row.fonte_url) : null,
    vigencia_inicio: row.vigencia_inicio != null ? String(row.vigencia_inicio) : null,
    vigencia_fim: row.vigencia_fim != null ? String(row.vigencia_fim) : null,
    status: (row.status as StatusBaseJuridica) || 'rascunho',
    revisado_em: row.revisado_em != null ? String(row.revisado_em) : null,
    revisado_por: row.revisado_por != null ? String(row.revisado_por) : null,
    observacoes: row.observacoes != null ? String(row.observacoes) : null,
    created_at: String(row.created_at || ''),
    updated_at: String(row.updated_at || ''),
  }
}

/** Item vencido (vigencia_fim passada) ou sem revisão há > 30 dias. */
export function itemPrecisaAtencao(
  item: BaseJuridicaItem,
  agora = new Date(),
): { vencido: boolean; semRevisao: boolean } {
  let vencido = false
  if (item.vigencia_fim) {
    const fim = new Date(item.vigencia_fim + 'T23:59:59')
    if (fim.getTime() < agora.getTime()) vencido = true
  }
  let semRevisao = false
  const ref = item.revisado_em || item.updated_at || item.created_at
  if (!ref) {
    semRevisao = true
  } else {
    const d = new Date(ref)
    const diff = agora.getTime() - d.getTime()
    if (diff > DIAS_ALERTA_REVISAO * 24 * 60 * 60 * 1000) semRevisao = true
  }
  return { vencido, semRevisao }
}
