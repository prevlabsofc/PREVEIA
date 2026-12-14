import type { TipoBaseJuridica } from './deteccao'

export type { TipoBaseJuridica }

export type StatusBaseJuridica =
  | 'rascunho'
  | 'pendente'
  | 'vigente'
  | 'revogado'
  | 'uso_condicionado'
  | 'consulta'
  | 'em_acompanhamento'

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
  beneficio: string | null
  aplicacao_tipo: string | null
  data_referencia: string | null
  aplicar_de: string | null
  aplicar_ate: string | null
  filiado_de: string | null
  filiado_ate: string | null
  ano_requisitos: number | null
  condicao_alternativa: string | null
  aplicar_quando: string | null
  nao_aplicar: string | null
  autorizacao_citacao: string | null
  vigencia_vazia_motivo: string | null
  resultado_auditoria: string | null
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
  'decreto',
  'enunciado',
  'adi',
  'resolucao',
  'orientacao',
  'irdr',
  'medida_provisoria',
]

export const STATUS_BASE_JURIDICA: StatusBaseJuridica[] = [
  'rascunho',
  'pendente',
  'vigente',
  'revogado',
  'uso_condicionado',
  'consulta',
  'em_acompanhamento',
]

export const DIAS_ALERTA_REVISAO = 30

function strOrNull(v: unknown): string | null {
  return v != null && String(v).trim() !== '' ? String(v) : null
}

function intOrNull(v: unknown): number | null {
  if (v == null || v === '') return null
  const n = Number(v)
  return Number.isInteger(n) ? n : null
}

export function rowParaItem(row: Record<string, unknown>): BaseJuridicaItem {
  return {
    id: String(row.id),
    tipo: row.tipo as TipoBaseJuridica,
    identificador: String(row.identificador || ''),
    identificador_norm: String(row.identificador_norm || ''),
    ementa: strOrNull(row.ementa),
    fonte_url: strOrNull(row.fonte_url),
    vigencia_inicio: strOrNull(row.vigencia_inicio),
    vigencia_fim: strOrNull(row.vigencia_fim),
    status: (row.status as StatusBaseJuridica) || 'rascunho',
    revisado_em: strOrNull(row.revisado_em),
    revisado_por: strOrNull(row.revisado_por),
    observacoes: strOrNull(row.observacoes),
    beneficio: strOrNull(row.beneficio),
    aplicacao_tipo: strOrNull(row.aplicacao_tipo),
    data_referencia: strOrNull(row.data_referencia),
    aplicar_de: strOrNull(row.aplicar_de),
    aplicar_ate: strOrNull(row.aplicar_ate),
    filiado_de: strOrNull(row.filiado_de),
    filiado_ate: strOrNull(row.filiado_ate),
    ano_requisitos: intOrNull(row.ano_requisitos),
    condicao_alternativa: strOrNull(row.condicao_alternativa),
    aplicar_quando: strOrNull(row.aplicar_quando),
    nao_aplicar: strOrNull(row.nao_aplicar),
    autorizacao_citacao: strOrNull(row.autorizacao_citacao),
    vigencia_vazia_motivo: strOrNull(row.vigencia_vazia_motivo),
    resultado_auditoria: strOrNull(row.resultado_auditoria),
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
