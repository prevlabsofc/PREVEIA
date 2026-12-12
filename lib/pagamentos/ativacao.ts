import { asDbPatch } from '@/lib/supabase/as-db-patch'
/**
 * Ativa plano / credita pacotes após confirmação de pagamento.
 * Idempotente via provedor_payment_id / payment_ref.
 */

import { tryCreateAdminClient } from '@/lib/supabase/admin'
import { creditarPacote } from '@/lib/planos/cota'
import {
  docsLimitDoPlano,
  normalizarPlano,
  type TipoCota,
} from '@/lib/planos/limites'
import type { CicloAssinatura, ItemPacoteCheckout } from '@/lib/pagamentos/types'

export type MetadataCheckout = {
  lawyerId: string
  tipo: 'assinatura' | 'pacote' | 'assinatura_com_pacotes'
  plano?: string | null
  ciclo?: CicloAssinatura | null
  pacotes?: ItemPacoteCheckout[]
  cupom?: string | null
}

export async function registrarPagamentoEAtivar(opts: {
  provedor: string
  paymentId: string
  subscriptionId?: string | null
  customerId?: string | null
  status: string
  valorCentavos: number
  metodo: 'pix' | 'credit_card' | 'unknown'
  meta: MetadataCheckout
}): Promise<{ ok: boolean; jaProcessado?: boolean; error?: string }> {
  const admin = tryCreateAdminClient()
  if (!admin) return { ok: false, error: 'config_ausente' }

  const { data: existente } = await admin
    .from('checkout_pagamentos')
    .select('id, status')
    .eq('provedor', opts.provedor)
    .eq('provedor_payment_id', opts.paymentId)
    .maybeSingle()

  if (existente?.status === 'pago') {
    return { ok: true, jaProcessado: true }
  }

  const pago =
    opts.status === 'RECEIVED' ||
    opts.status === 'CONFIRMED' ||
    opts.status === 'RECEIVED_IN_CASH' ||
    opts.status === 'pago' ||
    opts.status === 'PAID'

  const row = {
    lawyer_id: opts.meta.lawyerId,
    provedor: opts.provedor,
    provedor_payment_id: opts.paymentId,
    provedor_subscription_id: opts.subscriptionId || null,
    provedor_customer_id: opts.customerId || null,
    tipo: opts.meta.tipo,
    plano: opts.meta.plano || null,
    ciclo: opts.meta.ciclo || null,
    metodo: opts.metodo,
    status: pago ? 'pago' : String(opts.status || 'pendente').toLowerCase(),
    valor_centavos: opts.valorCentavos,
    pacotes: opts.meta.pacotes || [],
    cupom: opts.meta.cupom || null,
    metadata: opts.meta as unknown as Record<string, unknown>,
    paid_at: pago ? new Date().toISOString() : null,
    updated_at: new Date().toISOString(),
  }

  if (existente?.id) {
    await admin.from('checkout_pagamentos').update(row as never).eq('id', existente.id)
  } else {
    const { error } = await admin.from('checkout_pagamentos').insert(row)
    if (error) return { ok: false, error: error.message }
  }

  if (!pago) return { ok: true }

  // Ativa plano
  if (
    (opts.meta.tipo === 'assinatura' ||
      opts.meta.tipo === 'assinatura_com_pacotes') &&
    opts.meta.plano
  ) {
    const plano = normalizarPlano(opts.meta.plano)
    const patch: Record<string, unknown> = {
      plan: plano,
      docs_limit: docsLimitDoPlano(plano),
    }
    if (opts.customerId) patch.asaas_customer_id = opts.customerId
    if (opts.subscriptionId) patch.asaas_subscription_id = opts.subscriptionId
    await admin.from('lawyers').update(asDbPatch<'lawyers'>(patch as Record<string, unknown>) as never).eq('id', opts.meta.lawyerId)

    await admin.from('payments').insert({
      lawyer_id: opts.meta.lawyerId,
      plan: plano,
      amount: opts.valorCentavos,
      provider: opts.provedor,
      status: 'paid',
    })

    await admin.from('assinaturas').upsert(
      {
        lawyer_id: opts.meta.lawyerId,
        plano,
        ciclo: opts.meta.ciclo || 'mensal',
        status: 'ativa',
        provedor: opts.provedor,
        provedor_customer_id: opts.customerId || null,
        provedor_subscription_id: opts.subscriptionId || null,
        valor_centavos: opts.valorCentavos,
        updated_at: new Date().toISOString(),
      } as never,
      { onConflict: 'lawyer_id' },
    )

    try {
      const { NOTIF_TIPO } = await import('@/lib/notifications')
      await admin.from('notifications').insert({
        lawyer_id: opts.meta.lawyerId,
        title: `Pagamento confirmado! Plano ${plano} ativado.`,
        type: NOTIF_TIPO.success,
      })
    } catch {
      /* notificação opcional */
    }
  }

  // Credita pacotes (idempotente por payment_ref + pacote_id)
  const pacotes = opts.meta.pacotes || []
  for (const p of pacotes) {
    const ref = `${opts.paymentId}:${p.pacoteId}`
    const { data: ja } = await admin
      .from('cota_pacotes')
      .select('id')
      .eq('payment_ref', ref)
      .maybeSingle()
    if (ja) continue

    await creditarPacote({
      userId: opts.meta.lawyerId,
      tipo: p.tipo as TipoCota,
      quantidade: p.quantidade,
      pacoteId: p.pacoteId,
      precoCentavos: Math.round(p.precoBrl * 100),
      paymentRef: ref,
    })
  }

  return { ok: true }
}

export function parseExternalReference(ref: string | null | undefined): {
  lawyerId?: string
  plano?: string
  tipo?: string
} {
  const s = String(ref || '')
  // sub:lawyerId:plano | subpix:lawyerId:plano | avulso:lawyerId | pix:lawyerId
  const m = /^(sub|subpix|avulso|pix|pkg):([^:]+)(?::([^:]+))?/.exec(s)
  if (!m) return {}
  return {
    tipo: m[1],
    lawyerId: m[2],
    plano: m[3],
  }
}
