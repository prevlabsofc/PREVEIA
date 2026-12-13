/**
 * Constantes do ciclo Pix (InfinitePay não tem assinatura na API).
 * Ajustáveis por env sem redeploy de lógica.
 *
 * Z4: desconto anual + regras de indicação.
 */

/** Dias antes do vencimento para gerar link Pix + e-mail + notificação. */
export const PIX_DIAS_ANTES_VENCIMENTO = Number(
  process.env.PIX_DIAS_ANTES_VENCIMENTO || 5,
)

/** Lembrete adicional N dias após o vencimento. */
export const PIX_DIAS_LEMBRETE_APOS_VENCIMENTO = Number(
  process.env.PIX_DIAS_LEMBRETE_APOS_VENCIMENTO || 3,
)

/**
 * Após X dias sem pagamento a partir do vencimento, o acesso é bloqueado
 * (status past_due). Dados NÃO são apagados.
 */
export const PIX_DIAS_GRACE = Number(process.env.PIX_DIAS_GRACE || 5)

/**
 * Desconto % sobre (mensal × 12) no ciclo anual.
 * Preço anual = mensal × 12 × (1 − DESCONTO_ANUAL_PCT / 100).
 * 0 = sem desconto (preço cheio de 12 meses). Kauã define o valor.
 */
// TODO-INTEGRACAO: Kauã definir percentual de desconto anual
export const DESCONTO_ANUAL_PCT = 0

/** Texto da regra de cancelamento (mensal e anual). Mostrar antes de pagar. */
export const REGRA_CANCELAMENTO_ASSINATURA =
  'Ao cancelar, você mantém o acesso até o fim do período já pago. Não há reembolso proporcional do restante do ciclo.'

/** Dias de arrependimento (CDC) antes de liberar recompensa de indicação. */
export const INDICACAO_DIAS_ARREPENDIMENTO = 7

/**
 * Recompensa do indicador quando o indicado paga a 1ª mensalidade
 * e passa do prazo de arrependimento.
 */
export type IndicacaoRecompensaTipo = 'mes_gratis' | 'creditos_peticao'

export const INDICACAO_RECOMPENSA: {
  tipo: IndicacaoRecompensaTipo
  /** Meses grátis ou quantidade de créditos, conforme `tipo`. */
  valor: number
} = {
  // TODO-INTEGRACAO: Kauã confirmar tipo/valor da recompensa
  tipo: 'mes_gratis',
  valor: 1,
}

/** Limite de recompensas liberadas por indicador por mês civil (UTC). */
// TODO-INTEGRACAO: Kauã confirmar teto mensal de recompensas
export const INDICACAO_LIMITE_RECOMPENSAS_MES = 10

/** Cookie do código de indicação no browser. */
export const INDICACAO_COOKIE = 'marple_ref'

/** Validade do cookie de indicação (dias). */
export const INDICACAO_COOKIE_DIAS = 30

export function appBaseUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '') ||
    'https://marple.com.br'
  return raw.replace(/\/$/, '')
}

/** Link público de indicação. */
export function linkIndicacao(codigo: string): string {
  return `${appBaseUrl()}/r/${encodeURIComponent(codigo)}`
}

/**
 * Rótulo de economia anual para UI (null se DESCONTO_ANUAL_PCT <= 0).
 * Ex.: 16.67% ≈ "2 meses grátis"; senão "X% off".
 */
export function rotuloDescontoAnual(): string | null {
  const pct = Number(DESCONTO_ANUAL_PCT) || 0
  if (pct <= 0) return null
  const mesesEquiv = Math.round((pct / 100) * 12)
  if (mesesEquiv >= 1 && Math.abs(pct - (mesesEquiv * 100) / 12) < 0.6) {
    return `${mesesEquiv} ${mesesEquiv === 1 ? 'mês grátis' : 'meses grátis'}`
  }
  return `${arredondarPct(pct)}% off`
}

function arredondarPct(n: number): number {
  return Math.round(n * 10) / 10
}
