/**
 * Preços de checkout — função canônica usada em todas as telas/APIs.
 *
 * Pix (InfinitePay): preço cheio / base (Lei 13.455/2017).
 * Cartão (Asaas): taxa repassada no preço.
 *   preço_cartão = (0,94 × preço + 0,49) / 0,9101
 *
 * Planos mensais esperados: R$ 97 → R$ 100,73 | R$ 210 → ~R$ 217,44 | R$ 379 → R$ 391,99
 */

export type PrecosMetodo = {
  /** Preço Pix = preço base cheio. */
  pix: number
  /** Preço cartão com taxa Asaas repassada. */
  cartao: number
}

/** Arredonda para 2 casas (centavos BRL). */
export function arredondarBrl(valor: number): number {
  return Math.round((Number(valor) || 0) * 100) / 100
}

/** Preço Pix = preço cheio do plano/pacote (sem taxa repassada). */
export function precoPixCheio(precoBaseBrl: number): number {
  return arredondarBrl(precoBaseBrl)
}

/**
 * Preço no cartão (Asaas) com taxa repassada.
 * Única implementação — importe daqui (não duplicar a fórmula).
 */
export function precoCartaoComTaxa(precoPixBrl: number): number {
  const n = Number(precoPixBrl) || 0
  const bruto = (0.94 * n + 0.49) / 0.9101
  return arredondarBrl(bruto)
}

/** Alias legível: mesmo que `precoCartaoComTaxa`. */
export function precoNoCartao(precoPixBrl: number): number {
  return precoCartaoComTaxa(precoPixBrl)
}

/** Retorna os dois valores para exibir lado a lado no checkout. */
export function precosPorMetodo(precoBaseBrl: number): PrecosMetodo {
  const pix = precoPixCheio(precoBaseBrl)
  return { pix, cartao: precoCartaoComTaxa(pix) }
}

/** Soma itens (preço base) e devolve totais Pix e cartão. */
export function totaisCheckout(itensBaseBrl: number[]): PrecosMetodo {
  const base = arredondarBrl(itensBaseBrl.reduce((s, v) => s + (Number(v) || 0), 0))
  return precosPorMetodo(base)
}

export function formatarPrecoBrl(n: number): string {
  return arredondarBrl(n).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  })
}
