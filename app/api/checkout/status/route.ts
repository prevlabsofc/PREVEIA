/**
 * GET /api/checkout/status?id=pay_xxx|order_nsu
 * Polling de confirmação Pix / cartão.
 */

import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import {
  consultarPagamento,
  registrarPagamentoEAtivar,
  type ItemPacoteCheckout,
} from '@/lib/pagamentos'
import { tryCreateAdminClient } from '@/lib/supabase/admin'
import type { CheckoutPagamentoRow } from '@/lib/pagamentos/assinatura-tipos'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) {
    return Response.json({ paid: false, error: 'unauthorized' }, { status: 401 })
  }

  const id = new URL(req.url).searchParams.get('id')
  if (!id) return Response.json({ paid: false })

  try {
    const admin = tryCreateAdminClient()
    if (admin) {
      // Já pago no banco (webhook chegou)
      const { data: rows } = await admin
        .from('checkout_pagamentos')
        .select('*')
        .eq('provedor_payment_id', id)
        .eq('lawyer_id', sessao.user.id)
        .limit(5)

      const list = (rows || []) as CheckoutPagamentoRow[]
      const pago = list.find((r) => r.status === 'pago')
      if (pago) {
        return Response.json({ paid: true, status: 'pago', provedor: pago.provedor })
      }

      const pendente = list[0]
      if (pendente?.provedor === 'infinitepay') {
        // InfinitePay: sem payment_check completo sem slug/transaction — só webhook
        return Response.json({ paid: false, status: 'PENDING', provedor: 'infinitepay' })
      }

      if (pendente && pendente.provedor === 'asaas') {
        const status = await consultarPagamento(id)
        if (!status.paid) {
          return Response.json({ paid: false, status: status.status })
        }

        const meta = (pendente.metadata || {}) as {
          lawyerId?: string
          tipo?: 'assinatura' | 'pacote' | 'assinatura_com_pacotes'
          plano?: string
          ciclo?: 'mensal' | 'anual'
          pacotes?: ItemPacoteCheckout[]
          cupom?: string
        }

        await registrarPagamentoEAtivar({
          provedor: 'asaas',
          paymentId: id,
          subscriptionId: pendente.provedor_subscription_id,
          customerId: pendente.provedor_customer_id,
          status: 'CONFIRMED',
          valorCentavos: pendente.valor_centavos || 0,
          metodo: pendente.metodo === 'credit_card' ? 'credit_card' : 'pix',
          meta: {
            lawyerId: String(meta.lawyerId || pendente.lawyer_id),
            tipo: (meta.tipo || pendente.tipo) as
              | 'assinatura'
              | 'pacote'
              | 'assinatura_com_pacotes',
            plano: meta.plano || pendente.plano,
            ciclo: (meta.ciclo || pendente.ciclo) as 'mensal' | 'anual' | null,
            pacotes: (meta.pacotes || pendente.pacotes || []) as ItemPacoteCheckout[],
            cupom: meta.cupom || pendente.cupom,
          },
        })

        return Response.json({ paid: true, status: status.status })
      }
    }

    const status = await consultarPagamento(id)
    return Response.json({ paid: status.paid, status: status.status })
  } catch {
    return Response.json({ paid: false })
  }
}
