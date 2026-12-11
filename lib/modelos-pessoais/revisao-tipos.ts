/** Tipos da revisão do modelo pessoal (item 7 — seguro para Client Components). */

export type GravidadeRevisaoModelo = 'erro' | 'atencao' | 'forma'

export type StatusItemRevisaoModelo = 'pendente' | 'corrigido' | 'ignorado'

export type StatusRevisaoModelo = 'aberta' | 'concluida' | 'descartada'

export type OrigemRevisaoModelo = 'upload' | 'meus_modelos' | 'reabrir'

export type ItemRevisaoModelo = {
  /** ID estável na sessão (UUID do banco ou id local temporário). */
  id: string
  gravidade: GravidadeRevisaoModelo
  /** Trecho literal do modelo destacado. */
  trecho: string
  /** O que está errado, em uma frase. */
  problema: string
  /** Texto pronto sugerido para substituição. */
  sugestao: string
  /** Motivo curto. */
  motivo: string
  /** True quando a IA não tem certeza (tese / jurisprudência). */
  incerto: boolean
  status: StatusItemRevisaoModelo
  aprovado_por?: string | null
  aprovado_em?: string | null
  versao_aplicada?: number | null
  ordem?: number
}

export type ResultadoRevisaoModelo = {
  revisaoId: string | null
  itens: ItemRevisaoModelo[]
  /** Quando não há achados — linha única para a UI. */
  mensagemVazia: string | null
  semProblemas: boolean
}

export type RevisaoModeloResumo = {
  id: string
  modelo_id: string | null
  status: StatusRevisaoModelo
  origem: OrigemRevisaoModelo
  itens_encontrados: number
  mensagem_vazia: string | null
  created_at: string
  itens?: ItemRevisaoModelo[]
}

export const MSG_REVISAO_SEM_PROBLEMAS =
  'Revisei o modelo e não encontrei problemas.'

export const LABEL_GRAVIDADE: Record<GravidadeRevisaoModelo, string> = {
  erro: 'Erro',
  atencao: 'Atenção',
  forma: 'Forma',
}

export function corGravidade(g: GravidadeRevisaoModelo): {
  bg: string
  border: string
  text: string
  badge: string
} {
  if (g === 'erro') {
    return {
      bg: 'rgba(239,68,68,0.08)',
      border: 'rgba(239,68,68,0.35)',
      text: '#f87171',
      badge: '#EF4444',
    }
  }
  if (g === 'atencao') {
    return {
      bg: 'rgba(245,158,11,0.10)',
      border: 'rgba(245,158,11,0.40)',
      text: '#F59E0B',
      badge: '#F59E0B',
    }
  }
  return {
    bg: 'rgba(156,163,175,0.10)',
    border: 'rgba(156,163,175,0.35)',
    text: '#9CA3AF',
    badge: '#9CA3AF',
  }
}
