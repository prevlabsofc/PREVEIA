/**
 * POST /api/webhook-asaas
 * Confirma pagamento, ativa plano/pacote. Valida ASAAS_WEBHOOK_TOKEN.
 */

import {
  parseExternalReference,
  registrarPagamentoEAtivar,
  type ItemPacoteCheckout,
} from '@/lib/pagamentos'
import { tryCreateAdminClient } from '@/lib/supabase/admin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const tokenEsperado = process.env.ASAAS_WEBHOOK_TOKEN?.trim()
  if (tokenEsperado) {
    const recebido =
      req.headers.get('asaas-access-token') ||
      req.headers.get('Asaas-Access-Token') ||
      ''
    if (recebido !== tokenEsperado) {
      return Response.json({ error: 'token_invalido' }, { status: 401 })
    }
  }

  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return Response.json({ error: 'body_invalido' }, { status: 400 })
  }

  const evt = body as {
    event?: string
    payment?: {
      id?: string
      status?: string
      value?: number
      billingType?: string
      customer?: string
      subscription?: string
      externalReference?: string
      description?: string
    }
  }

  const event = String(evt.event || '')
  const payment = evt.payment

  if (
    !payment?.id ||
    ![
      'PAYMENT_CONFIRMED',
      'PAYMENT_RECEIVED',
      'PAYMENT_APPROVED_BY_RISK_ANALYSIS',
    ].includes(event)
  ) {
    return Response.json({ received: true, ignored: true })
  }

  const admin = tryCreateAdminClient()
  if (!admin) {
    return Response.json({ error: 'config' }, { status: 503 })
  }

  const { data: pendente } = await admin
    .from('checkout_pagamentos')
    .select('*')
    .eq('provedor', 'asaas')
    .eq('provedor_payment_id', payment.id)
    .maybeSingle()

  let lawyerId = pendente?.lawyer_id as string | undefined
  let plano = (pendente?.plano as string | null) || null
  let ciclo = (pendente?.ciclo as 'mensal' | 'anual' | null) || null
  let tipo = (pendente?.tipo as
    | 'assinatura'
    | 'pacote'
    | 'assinatura_com_pacotes'
    | undefined) || undefined
  let pacotes = (pendente?.pacotes || []) as ItemPacoteCheckout[]
  let cupom = (pendente?.cupom as string | null) || null

  if (!lawyerId) {
    const parsed = parseExternalReference(payment.externalReference)
    lawyerId = parsed.lawyerId
    if (parsed.plano) plano = parsed.plano
    if (parsed.tipo === 'pkg' || parsed.tipo === 'avulso' || parsed.tipo === 'pix') {
      tipo = tipo || 'pacote'
    } else {
      tipo = tipo || 'assinatura'
    }
  }

  if (!lawyerId) {
    return Response.json({ received: true, sem_lawyer: true })
  }

  const metodo =
    String(payment.billingType || '').toUpperCase() === 'PIX'
      ? 'pix'
      : String(payment.billingType || '').toUpperCase() === 'CREDIT_CARD'
        ? 'credit_card'
        : 'unknown'

  const result = await registrarPagamentoEAtivar({
    provedor: 'asaas',
    paymentId: payment.id,
    subscriptionId: payment.subscription || pendente?.provedor_subscription_id,
    customerId: payment.customer || pendente?.provedor_customer_id,
    status: payment.status || 'CONFIRMED',
    valorCentavos: Math.round(Number(payment.value || 0) * 100),
    metodo,
    meta: {
      lawyerId,
      tipo: tipo || (plano ? 'assinatura' : 'pacote'),
      plano,
      ciclo,
      pacotes,
      cupom,
    },
  })

  if (!result.ok) {
    return Response.json({ error: result.error }, { status: 500 })
  }

  return Response.json({
    received: true,
    processado: true,
    duplicado: result.jaProcessado || false,
  })
}
