/**
 * POST /api/cancelar-assinatura
 * Cancela no gateway; mantém status `ativa` até current_period_end
 * (flag cancel_at_period_end no metadata). Dados preservados.
 */

import Stripe from 'stripe'
import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import { tryCreateAdminClient, supabaseAdmin } from '@/lib/supabase/admin'
import {
  lerMetadata,
  type AssinaturaRowExt,
} from '@/lib/pagamentos/assinatura-tipos'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function asaasBaseUrl(): string {
  const v = String(process.env.ASAAS_ENV || 'sandbox').toLowerCase()
  const prod = v === 'producao' || v === 'production'
  return prod ? 'https://api.asaas.com/v3' : 'https://api-sandbox.asaas.com/v3'
}

async function cancelarAsaasSubscription(subscriptionId: string): Promise<{
  ok: boolean
  error?: string
}> {
  const key = process.env.ASAAS_API_KEY?.trim()
  if (!key) return { ok: false, error: 'ASAAS_API_KEY ausente' }

  const res = await fetch(
    `${asaasBaseUrl()}/subscriptions/${subscriptionId}`,
    {
      method: 'DELETE',
      headers: {
        access_token: key,
        'Content-Type': 'application/json',
      },
    },
  )
  if (!res.ok && res.status !== 404) {
    const data = (await res.json().catch(() => ({}))) as {
      errors?: { description?: string }[]
    }
    return {
      ok: false,
      error: data.errors?.[0]?.description || `Asaas HTTP ${res.status}`,
    }
  }
  return { ok: true }
}

export async function POST(req: Request) {
  try {
    const sessao = await sessaoDaRequisicao(req)
    let userId: string | null = sessao?.user.id || null

    if (!userId) {
      const token = (req.headers.get('Authorization') || '').replace(
        /^Bearer\s+/i,
        '',
      )
      if (token) {
        const { data, error } = await supabaseAdmin.auth.getUser(token)
        if (!error && data.user) userId = data.user.id
      }
    }

    if (!userId) {
      return Response.json({ error: 'unauthorized' }, { status: 401 })
    }

    const admin = tryCreateAdminClient()
    if (!admin) {
      return Response.json({ error: 'config' }, { status: 503 })
    }

    const { data: subRaw } = await admin
      .from('assinaturas')
      .select('*')
      .eq('lawyer_id', userId)
      .maybeSingle()

    const sub = subRaw as AssinaturaRowExt | null
    const meta = lerMetadata(sub?.metadata)
    const asaasSubId = sub?.provedor_subscription_id || null

    let cancelouGateway = false

    if (
      asaasSubId &&
      String(sub?.provedor || 'asaas').toLowerCase() === 'asaas' &&
      !asaasSubId.startsWith('anual-parc:')
    ) {
      const r = await cancelarAsaasSubscription(asaasSubId)
      if (!r.ok) {
        return Response.json({ error: r.error }, { status: 502 })
      }
      cancelouGateway = true
    } else if (asaasSubId?.startsWith('anual-parc:')) {
      // Anual parcelado: sem subscription Asaas — só flag local até fim do período
      cancelouGateway = true
    }

    const { data: lawyer } = await admin
      .from('lawyers')
      .select('stripe_subscription_id')
      .eq('id', userId)
      .maybeSingle()

    const stripeSubId = (
      lawyer as { stripe_subscription_id?: string | null } | null
    )?.stripe_subscription_id

    if (stripeSubId && process.env.STRIPE_SECRET_KEY) {
      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY)
      await stripe.subscriptions.update(stripeSubId, {
        cancel_at_period_end: true,
      })
      cancelouGateway = true
    }

    if (sub?.id) {
      // Mantém `ativa` para o acesso continuar até current_period_end
      await admin
        .from('assinaturas')
        .update({
          metadata: {
            ...meta,
            cancel_at_period_end: true,
            cancelado_em: new Date().toISOString(),
          },
          updated_at: new Date().toISOString(),
        } as never)
        .eq('id', sub.id)
    }

    if (!cancelouGateway && !sub) {
      return Response.json(
        { error: 'Nenhuma assinatura ativa' },
        { status: 400 },
      )
    }

    const { NOTIF_TIPO } = await import('@/lib/notifications')
    await admin.from('notifications').insert({
      lawyer_id: userId,
      title:
        'Assinatura cancelada. Você ainda tem acesso até o fim do período pago.',
      type: NOTIF_TIPO.warning,
    })

    return Response.json({ ok: true })
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'erro_cancelar'
    return Response.json({ error: msg }, { status: 500 })
  }
}
