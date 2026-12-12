/** Tipos da fila de correção de modelos (F3-06 / Prompt N). */

export type EscopoCorrecaoModelo = 'marple' | 'escritorio'

export type TipoModeloCorrecao = 'padrao' | 'lawyer_template' | 'modelo_pessoal'

export type OrigemCorrecaoModelo = 'peticao' | 'revisao' | 'varredura'

export type StatusCorrecaoModelo = 'pendente' | 'aprovada' | 'rejeitada'

export type ItemBaseJuridica = {
  id: string
  citacao: string
  descricao: string
  texto: string
}

export type SugestaoCorrecaoModelo = {
  id: string
  escopo: EscopoCorrecaoModelo
  modelo_tipo: TipoModeloCorrecao
  modelo_ref: string
  modelo_nome: string
  modelo_pessoal_id: string | null
  lawyer_template_id: string | null
  padrao_id: string | null
  office_id: string | null
  trecho_atual: string
  trecho_sugerido: string
  motivo: string
  fonte_id: string | null
  fonte_citacao: string | null
  fonte_descricao: string | null
  origem: OrigemCorrecaoModelo
  origem_ref: string | null
  status: StatusCorrecaoModelo
  decidido_por: string | null
  decidido_em: string | null
  motivo_rejeicao: string | null
  versao_aplicada: number | null
  mudanca_resumo: string | null
  revisado_em: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export type NovaSugestaoCorrecao = {
  escopo: EscopoCorrecaoModelo
  modelo_tipo: TipoModeloCorrecao
  modelo_ref: string
  modelo_nome?: string
  modelo_pessoal_id?: string | null
  lawyer_template_id?: string | null
  padrao_id?: string | null
  office_id?: string | null
  trecho_atual: string
  trecho_sugerido: string
  motivo: string
  fonte_id?: string | null
  fonte_citacao?: string | null
  fonte_descricao?: string | null
  origem: OrigemCorrecaoModelo
  origem_ref?: string | null
  created_by?: string | null
}

export const LABEL_STATUS_CORRECAO: Record<StatusCorrecaoModelo, string> = {
  pendente: 'Pendente',
  aprovada: 'Aprovada',
  rejeitada: 'Rejeitada',
}

export const LABEL_ORIGEM_CORRECAO: Record<OrigemCorrecaoModelo, string> = {
  peticao: 'Petição',
  revisao: 'Revisão do modelo',
  varredura: 'Varredura mensal',
}

export const LABEL_ESCOPO_CORRECAO: Record<EscopoCorrecaoModelo, string> = {
  marple: 'Marple (sistema)',
  escritorio: 'Escritório',
}
