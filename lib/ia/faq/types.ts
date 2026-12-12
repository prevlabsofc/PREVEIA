export type StatusFaq = 'rascunho' | 'vigente' | 'vencida' | 'revogada'

export const STATUS_FAQ: StatusFaq[] = [
  'rascunho',
  'vigente',
  'vencida',
  'revogada',
]

export type IaFaqItem = {
  id: string
  pergunta_canonica: string
  variacoes: string[]
  resposta_revisada: string
  fonte_item_id: string | null
  texto_busca: string
  status: StatusFaq
  validade_ate: string | null
  revisado_em: string | null
  revisado_por: string | null
  usos_count: number
  observacoes: string | null
  created_at: string
  updated_at: string
}

export type FaqMatch = {
  id: string
  pergunta_canonica: string
  resposta_revisada: string
  fonte_item_id: string | null
  similaridade: number
  usos_count: number
}

export function rowParaFaq(row: Record<string, unknown>): IaFaqItem {
  const variacoesRaw = row.variacoes
  let variacoes: string[] = []
  if (Array.isArray(variacoesRaw)) {
    variacoes = variacoesRaw.map((v) => String(v)).filter(Boolean)
  }
  return {
    id: String(row.id),
    pergunta_canonica: String(row.pergunta_canonica || ''),
    variacoes,
    resposta_revisada: String(row.resposta_revisada || ''),
    fonte_item_id: row.fonte_item_id != null ? String(row.fonte_item_id) : null,
    texto_busca: String(row.texto_busca || ''),
    status: (row.status as StatusFaq) || 'rascunho',
    validade_ate: row.validade_ate != null ? String(row.validade_ate) : null,
    revisado_em: row.revisado_em != null ? String(row.revisado_em) : null,
    revisado_por: row.revisado_por != null ? String(row.revisado_por) : null,
    usos_count: typeof row.usos_count === 'number' ? row.usos_count : Number(row.usos_count) || 0,
    observacoes: row.observacoes != null ? String(row.observacoes) : null,
    created_at: String(row.created_at || ''),
    updated_at: String(row.updated_at || ''),
  }
}

/** FAQ utilizável no chat: vigente, revisada, não vencida por data. */
export function faqElegivelParaChat(
  item: Pick<IaFaqItem, 'status' | 'revisado_em' | 'validade_ate'>,
  agora = new Date(),
): boolean {
  if (item.status !== 'vigente') return false
  if (!item.revisado_em) return false
  if (item.validade_ate) {
    const fim = new Date(item.validade_ate + 'T23:59:59')
    if (fim.getTime() < agora.getTime()) return false
  }
  return true
}
