/**
 * Limiar e flags da FAQ do chat (F4-07).
 * Só usa FAQ quando a similaridade for MUITO alta — na dúvida, resposta normal.
 */

/** Default alto: exige quase match de sentido. Override: FAQ_SIMILARIDADE_LIMIAR */
export const FAQ_SIMILARIDADE_LIMIAR_DEFAULT = 0.82

/** Limiar mínimo passado à RPC (pré-filtro); o app aplica o limiar final. */
export const FAQ_RPC_LIMIAR_PREFILTRO = 0.45

export function limiarSimilaridadeFaq(): number {
  const raw = process.env.FAQ_SIMILARIDADE_LIMIAR
  if (raw == null || raw.trim() === '') return FAQ_SIMILARIDADE_LIMIAR_DEFAULT
  const n = Number(raw)
  if (!Number.isFinite(n)) return FAQ_SIMILARIDADE_LIMIAR_DEFAULT
  return Math.min(1, Math.max(0, n))
}
