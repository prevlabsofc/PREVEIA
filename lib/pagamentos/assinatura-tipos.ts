/**
 * Tipos estendidos de assinatura / checkout (colunas do migration T_pagamentos
 * e CHECKOUT_ASAAS que ainda podem faltar no database.types gerado).
 */

import type { Json } from '@/lib/supabase/database.types'
import type { CicloAssinatura, MetodoPagamento } from '@/lib/pagamentos/types'

export type AssinaturaStatus =
  | 'pendente'
  | 'ativa'
  | 'cancelada'
  | 'past_due'
  | 'expirada'

export type AssinaturaMetadata = {
  periodo_pago_ate?: string | null
  metodo_pagamento?: MetodoPagamento | string | null
  pix_checkout_url?: string | null
  pix_order_nsu?: string | null
  pix_invoice_slug?: string | null
  lembrete_d5_em?: string | null
  lembrete_venc_em?: string | null
  lembrete_d3_em?: string | null
  acesso_bloqueado_em?: string | null
  cancel_at_period_end?: boolean
  /** Hash do cartão (antifraude indicação Z4). */
  cartao_hash?: string | null
  indicacao_bonus_meses?: number
  ultima_recompensa_indicacao?: string | null
  [key: string]: unknown
}

export type AssinaturaRowExt = {
  id: string
  lawyer_id: string | null
  office_id: string | null
  plano: string | null
  ciclo: string | null
  status: string | null
  valor_centavos: number | null
  current_period_end: string | null
  metadata: AssinaturaMetadata | Json | null
  provedor?: string | null
  provedor_customer_id?: string | null
  provedor_subscription_id?: string | null
  metodo_pagamento?: string | null
  pix_checkout_url?: string | null
  pix_order_nsu?: string | null
  pix_lembrete_enviado_em?: string | null
  acesso_bloqueado_em?: string | null
  updated_at?: string | null
  created_at?: string | null
}

export type CheckoutPagamentoRow = {
  id: string
  lawyer_id: string
  assinatura_id?: string | null
  tipo: 'assinatura' | 'pacote' | 'assinatura_com_pacotes' | string
  provedor: string
  provedor_payment_id: string
  provedor_subscription_id?: string | null
  provedor_customer_id?: string | null
  status: string
  metodo: string
  plano?: string | null
  ciclo?: string | null
  valor_centavos: number
  pacotes?: unknown
  cupom?: string | null
  metadata?: Record<string, unknown> | null
  paid_at?: string | null
  created_at?: string | null
  updated_at?: string | null
}

export function lerMetadata(
  raw: AssinaturaMetadata | Json | null | undefined,
): AssinaturaMetadata {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  return raw as AssinaturaMetadata
}

export function periodoPagoAte(row: AssinaturaRowExt): Date | null {
  const meta = lerMetadata(row.metadata)
  const iso = meta.periodo_pago_ate || row.current_period_end
  if (!iso) return null
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d
}

export type UpsertAssinaturaInput = {
  lawyer_id: string
  office_id?: string | null
  plano: string
  ciclo: CicloAssinatura | string
  status: AssinaturaStatus | string
  valor_centavos: number
  current_period_end: string | null
  provedor?: string
  provedor_customer_id?: string | null
  provedor_subscription_id?: string | null
  metodo_pagamento?: string | null
  pix_checkout_url?: string | null
  pix_order_nsu?: string | null
  metadata?: AssinaturaMetadata
  updated_at?: string
}
