/**
 * GET /api/checkout/status?id=pay_xxx
 * Polling de confirmação Pix / cartão.
 */

import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import {
  consultarPagamento,
  registrarPagamentoEAtivar,
  type ItemPacoteCheckout,
} from '@/lib/pagamentos'
import { tryCreateAdminClient } from '@/lib/supabase/admin'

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
    const status = await consultarPagamento(id)
    if (!status.paid) {
      return Response.json({ paid: false, status: status.status })
    }

    const admin = tryCreateAdminClient()
    if (admin) {
      const { data: row } = await admin
        .from('checkout_pagamentos')
        .select('*')
        .eq('provedor', 'asaas')
        .eq('provedor_payment_id', id)
        .maybeSingle()

      if (row && row.lawyer_id === sessao.user.id) {
        const meta = (row.metadata || {}) as {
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
          subscriptionId: row.provedor_subscription_id,
          customerId: row.provedor_customer_id,
          status: 'CONFIRMED',
          valorCentavos: row.valor_centavos || 0,
          metodo: row.metodo === 'credit_card' ? 'credit_card' : 'pix',
          meta: {
            lawyerId: String(meta.lawyerId || row.lawyer_id),
            tipo: (meta.tipo || row.tipo) as
              | 'assinatura'
              | 'pacote'
              | 'assinatura_com_pacotes',
            plano: meta.plano || row.plano,
            ciclo: (meta.ciclo || row.ciclo) as 'mensal' | 'anual' | null,
            pacotes: (meta.pacotes || row.pacotes || []) as ItemPacoteCheckout[],
            cupom: meta.cupom || row.cupom,
          },
        })
      }
    }

    return Response.json({ paid: true, status: status.status })
  } catch {
    return Response.json({ paid: false })
  }
}
