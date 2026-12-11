import Stripe from 'stripe'
import { precoAnualDoPlano, precoMensalDoPlano } from '@/lib/planos/limites'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!)

/** Centavos — alinhado a lib/planos/limites.ts (legado Stripe). */
const PLANOS: Record<string, { nome: string; mensal: number; anual: number }> = {
  starter: {
    nome: 'Plano Autônomo',
    mensal: Math.round(precoMensalDoPlano('starter') * 100),
    anual: Math.round(precoAnualDoPlano('starter') * 100),
  },
  plus: {
    nome: 'Plano Pequeno',
    mensal: Math.round(precoMensalDoPlano('plus') * 100),
    anual: Math.round(precoAnualDoPlano('plus') * 100),
  },
  premium: {
    nome: 'Plano Médio',
    mensal: Math.round(precoMensalDoPlano('premium') * 100),
    anual: Math.round(precoAnualDoPlano('premium') * 100),
  },
  enterprise: {
    nome: 'Plano Enterprise',
    mensal: Math.round(precoMensalDoPlano('enterprise') * 100),
    anual: Math.round(precoAnualDoPlano('enterprise') * 100),
  },
}

export async function POST(req: Request) {
  try {
    const { plano, lawyerId, email, anual } = await req.json()
    const config = PLANOS[plano]
    if (!config) return Response.json({ error: 'Plano inválido' }, { status: 400 })

    const valor = anual ? config.anual : config.mensal
    const intervalo = anual ? 'year' : 'month'

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      payment_method_types: ['card'],
      customer_email: email,
      line_items: [{
        price_data: {
          currency: 'brl',
          product_data: { name: `${config.nome} (${anual ? 'Anual' : 'Mensal'})` },
          unit_amount: valor,
          recurring: { interval: intervalo as 'month' | 'year' },
        },
        quantity: 1,
      }],
      metadata: { lawyerId, plano },
      success_url: `${process.env.NEXT_PUBLIC_APP_URL}/assinatura?sucesso=1`,
      cancel_url: `${process.env.NEXT_PUBLIC_APP_URL}/assinatura?cancelado=1`,
    })

    return Response.json({ url: session.url })
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'erro'
    return Response.json({ error: msg }, { status: 500 })
  }
}
