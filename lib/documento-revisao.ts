/**
 * Status de revisão do documento (F1-09 / F1-10).
 * Download liberado somente com `revisado`.
 */

export const REVISAO_STATUS = [
  'pendente',
  'em_revisao',
  'revisado',
  'erro',
] as const

export type RevisaoStatus = (typeof REVISAO_STATUS)[number]

export const MSG_REVISAO_ANDAMENTO = 'Revisão em andamento…'
export const MSG_REVISAO_ERRO =
  'Não foi possível concluir a revisão deste documento.'
export const MSG_DOWNLOAD_BLOQUEADO_REVISAO =
  'Download bloqueado: a revisão do documento ainda não terminou.'

export function normalizarRevisaoStatus(
  raw: unknown,
): RevisaoStatus | null {
  if (typeof raw !== 'string') return null
  const v = raw.trim().toLowerCase()
  if ((REVISAO_STATUS as readonly string[]).includes(v)) {
    return v as RevisaoStatus
  }
  return null
}

/** true se o download pode ser liberado. null/legado → libera (pré-migration). */
export function downloadLiberado(status: RevisaoStatus | null | undefined): boolean {
  if (status == null) return true
  return status === 'revisado'
}

export function downloadBloqueadoPorRevisao(
  status: RevisaoStatus | null | undefined,
): boolean {
  return status === 'pendente' || status === 'em_revisao'
}

export function revisaoComErro(status: RevisaoStatus | null | undefined): boolean {
  return status === 'erro'
}
