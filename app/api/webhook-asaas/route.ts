/**
 * POST /api/webhook-asaas
 * Confirma pagamento, renova período, trata falha (aviso; Asaas retenta).
 * Valida ASAAS_WEBHOOK_TOKEN.
 */

import {
  parseExternalReference,
  registrarPagamentoEAtivar,
  type ItemPacoteCheckout,
} from '@/lib/pagamentos'
import { tryCreateAdminClient } from '@/lib/supabase/admin'
import { NOTIF_TIPO } from '@/lib/notifications'
import type { CheckoutPagamentoRow } from '@/lib/pagamentos/assinatura-tipos'
import {
  calcularProximoPeriodoPago,
  currentPeriodEndComGrace,
} from '@/lib/pagamentos/renovacao'
import { lerMetadata, type AssinaturaRowExt } from '@/lib/pagamentos/assinatura-tipos'
import { ipDaRequisicao } from '@/lib/planos/anti-abuso'
import {
  marcarWebhookInvalido,
  rateLimitWebhook,
  registrarWebhookEvento,
} from '@/lib/seguranca/webhook-idempotencia'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const EVENTOS_PAGO = [
  'PAYMENT_CONFIRMED',
  'PAYMENT_RECEIVED',
  'PAYMENT_APPROVED_BY_RISK_ANALYSIS',
]

const EVENTOS_FALHA = [
  'PAYMENT_OVERDUE',
  'PAYMENT_DELETED',
  'PAYMENT_REFUNDED',
  'PAYMENT_CHARGEBACK_REQUESTED',
  'PAYMENT_CHARGEBACK_DISPUTE',
  'PAYMENT_AWAITING_CHARGEBACK_REVERSAL',
  'PAYMENT_DUNNING_REQUESTED',
]

export async function POST(req: Request) {
  const ip = ipDaRequisicao(req)
  const rl = await rateLimitWebhook('asaas', ip)
  if (!rl.ok && rl.response) return rl.response

  const tokenEsperado = process.env.ASAAS_WEBHOOK_TOKEN?.trim()
  if (tokenEsperado) {
    const recebido =
      req.headers.get('asaas-access-token') ||
      req.headers.get('Asaas-Access-Token') ||
      ''
    if (recebido !== tokenEsperado) {
      await marcarWebhookInvalido({
        origem: 'asaas',
        ip,
        motivo: 'token_invalido',
      })
      return Response.json({ error: 'token_invalido' }, { status: 401 })
    }
  }

  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return Response.json({ error: 'body_invalido' }, { status: 400 })
  }

  const evt = body as {
    event?: string
    id?: string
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

  if (!payment?.id) {
    return Response.json({ received: true, ignored: true })
  }

  const eventoId = `${event}:${payment.id}:${evt.id || ''}`
  const idem = await registrarWebhookEvento({
    origem: 'asaas',
    eventoId,
    resumo: { event, payment_id: payment.id },
  })
  if (!idem.novo) {
    return Response.json({ received: true, duplicate: true })
  }

  const admin = tryCreateAdminClient()
  if (!admin) {
    return Response.json({ error: 'config' }, { status: 503 })
  }

  // —— Falha / atraso: avisar; Asaas continua tentando conforme config ——
  if (EVENTOS_FALHA.includes(event)) {
    const parsed = parseExternalReference(payment.externalReference)
    let lawyerId = parsed.lawyerId

    if (!lawyerId && payment.subscription) {
      const { data: subRaw } = await admin
        .from('assinaturas')
        .select('*')
        .eq('provedor_subscription_id', payment.subscription)
        .maybeSingle()
      const sub = subRaw as AssinaturaRowExt | null
      lawyerId = sub?.lawyer_id || undefined
      if (sub?.id && lawyerId) {
        const meta = lerMetadata(sub.metadata)
        await admin
          .from('assinaturas')
          .update({
            status: event === 'PAYMENT_REFUNDED' ? 'past_due' : 'past_due',
            metadata: {
              ...meta,
              ultima_falha_asaas: event,
              ultima_falha_em: new Date().toISOString(),
            },
            updated_at: new Date().toISOString(),
          } as never)
          .eq('id', sub.id)
      }
    }

    if (lawyerId) {
      await admin.from('notifications').insert({
        lawyer_id: lawyerId,
        title:
          event === 'PAYMENT_REFUNDED'
            ? 'Pagamento estornado. Verifique sua forma de pagamento.'
            : 'Falha na cobrança do cartão. O Asaas tentará novamente. Atualize o cartão se necessário.',
        type: NOTIF_TIPO.warning,
        link: '/assinatura',
      })
    }

    return Response.json({ received: true, falha_registrada: true })
  }

  if (!EVENTOS_PAGO.includes(event)) {
    return Response.json({ received: true, ignored: true })
  }

  const { data: pendenteRaw } = await admin
    .from('checkout_pagamentos')
    .select('*')
    .eq('provedor', 'asaas')
    .eq('provedor_payment_id', payment.id)
    .maybeSingle()

  const pendente = pendenteRaw as CheckoutPagamentoRow | null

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

  // Renovação recorrente Asaas: achar assinatura pela subscription id
  if ((!lawyerId || !plano) && payment.subscription) {
    const { data: subRaw } = await admin
      .from('assinaturas')
      .select('*')
      .eq('provedor_subscription_id', payment.subscription)
      .maybeSingle()
    const sub = subRaw as AssinaturaRowExt | null
    if (sub?.lawyer_id) {
      lawyerId = lawyerId || sub.lawyer_id || undefined
      plano = plano || sub.plano
      ciclo = ciclo || (sub.ciclo === 'anual' ? 'anual' : 'mensal')
      tipo = tipo || 'assinatura'

      // Renova período imediatamente (idempotente via checkout_pagamentos)
      const cicloSafe = ciclo || 'mensal'
      const periodoPago = calcularProximoPeriodoPago(cicloSafe)
      const meta = lerMetadata(sub.metadata)
      await admin
        .from('assinaturas')
        .update({
          status: 'ativa',
          current_period_end: currentPeriodEndComGrace(periodoPago),
          metadata: {
            ...meta,
            periodo_pago_ate: periodoPago,
            lembrete_d5_em: null,
            lembrete_0_em: null,
            lembrete_d3_em: null,
            acesso_bloqueado_em: null,
            ultima_renovacao_asaas: new Date().toISOString(),
          },
          acesso_bloqueado_em: null,
          updated_at: new Date().toISOString(),
        } as never)
        .eq('id', sub.id)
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
