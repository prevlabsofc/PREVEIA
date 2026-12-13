/**
 * POST /api/webhook-infinitepay
 * InfinitePay não assina webhooks — SEMPRE confirmar via payment_check.
 */

import {
  infinitePayPaymentCheck,
  parseExternalReference,
  registrarPagamentoEAtivar,
  type ItemPacoteCheckout,
} from '@/lib/pagamentos'
import { tryCreateAdminClient } from '@/lib/supabase/admin'
import type { CheckoutPagamentoRow } from '@/lib/pagamentos/assinatura-tipos'
import { ipDaRequisicao } from '@/lib/planos/anti-abuso'
import {
  rateLimitWebhook,
  registrarWebhookEvento,
} from '@/lib/seguranca/webhook-idempotencia'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type WebhookBody = {
  invoice_slug?: string
  slug?: string
  amount?: number
  paid_amount?: number
  installments?: number
  capture_method?: string
  transaction_nsu?: string
  order_nsu?: string
  receipt_url?: string
  event?: string
}

export async function POST(req: Request) {
  const ip = ipDaRequisicao(req)
  const rl = await rateLimitWebhook('infinitepay', ip)
  if (!rl.ok && rl.response) return rl.response

  const body = (await req.json().catch(() => null)) as WebhookBody | null
  if (!body || typeof body !== 'object') {
    return Response.json({ error: 'body_invalido' }, { status: 400 })
  }

  const orderNsu = String(body.order_nsu || '')
  const transactionNsu = String(body.transaction_nsu || '')
  const slug = String(body.invoice_slug || body.slug || '')

  if (!orderNsu || !transactionNsu || !slug) {
    // Responder 200 para eventos incompletos (created etc.) e evitar retry storm
    return Response.json({ received: true, ignored: true, motivo: 'campos_ausentes' })
  }

  const idem = await registrarWebhookEvento({
    origem: 'infinitepay',
    eventoId: `${orderNsu}:${transactionNsu}`,
    resumo: { orderNsu, transactionNsu, slug },
  })
  if (!idem.novo) {
    return Response.json({ received: true, duplicate: true })
  }

  const check = await infinitePayPaymentCheck({
    orderNsu,
    transactionNsu,
    slug,
  })

  if (!check.paid) {
    return Response.json({ received: true, paid: false })
  }

  const admin = tryCreateAdminClient()
  if (!admin) {
    return Response.json({ error: 'config' }, { status: 503 })
  }

  const { data: pendenteRaw } = await admin
    .from('checkout_pagamentos')
    .select('*')
    .eq('provedor', 'infinitepay')
    .eq('provedor_payment_id', orderNsu)
    .maybeSingle()

  const pendente = pendenteRaw as CheckoutPagamentoRow | null

  let lawyerId = pendente?.lawyer_id
  let plano = pendente?.plano || null
  let ciclo = (pendente?.ciclo as 'mensal' | 'anual' | null) || null
  let tipo = pendente?.tipo as
    | 'assinatura'
    | 'pacote'
    | 'assinatura_com_pacotes'
    | undefined
  let pacotes = (pendente?.pacotes || []) as ItemPacoteCheckout[]
  let cupom = pendente?.cupom || null

  if (!lawyerId) {
    const parsed = parseExternalReference(orderNsu)
    lawyerId = parsed.lawyerId
    if (parsed.plano && parsed.plano !== String(Number(parsed.plano))) {
      // renpix:id:timestamp — plano não vem no NSU
      if (parsed.tipo !== 'renpix') plano = parsed.plano
    }
    if (parsed.tipo === 'pkg' || parsed.tipo === 'avulso' || parsed.tipo === 'pix') {
      tipo = tipo || 'pacote'
    } else {
      tipo = tipo || 'assinatura'
    }
  }

  // Renovação: buscar assinatura pelo order_nsu
  if (!lawyerId || !plano) {
    const { data: subRaw } = await admin
      .from('assinaturas')
      .select('*')
      .eq('pix_order_nsu', orderNsu)
      .maybeSingle()
    const sub = subRaw as {
      lawyer_id?: string
      plano?: string
      ciclo?: string
    } | null
    if (sub?.lawyer_id) {
      lawyerId = lawyerId || sub.lawyer_id
      plano = plano || sub.plano || null
      ciclo = ciclo || (sub.ciclo === 'anual' ? 'anual' : 'mensal')
      tipo = tipo || 'assinatura'
    }
  }

  if (!lawyerId) {
    return Response.json({ received: true, sem_lawyer: true })
  }

  const valorCentavos =
    typeof body.amount === 'number'
      ? body.amount
      : pendente?.valor_centavos || 0

  const result = await registrarPagamentoEAtivar({
    provedor: 'infinitepay',
    paymentId: orderNsu,
    customerId: lawyerId,
    status: 'PAID',
    valorCentavos,
    metodo: 'pix',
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
