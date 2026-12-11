/**
 * POST /api/consumo/comprar-pacote
 * Cria cobrança Pix/cartão (Abacatepay) para pacote avulso.
 * Body: { pacoteId: 'mensagens_500' | 'peticoes_20', nome, email, cpf, celular }
 */

import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { PACOTES_AVULSOS, normalizarPlano, type PacoteAvulsoId } from '@/lib/planos/limites'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  const body = await req.json().catch(() => ({}))
  const pacoteId = String(body.pacoteId || '') as PacoteAvulsoId
  const pacote = PACOTES_AVULSOS[pacoteId]
  if (!pacote) {
    return Response.json({ error: 'pacote_invalido' }, { status: 400 })
  }

  const { data: lawyer } = await contexto.sessao.supabase
    .from('lawyers')
    .select('id, plan, name, email, cpf, whatsapp, phone')
    .eq('id', contexto.sessao.user.id)
    .maybeSingle()

  if (!lawyer) {
    return Response.json({ error: 'perfil_nao_encontrado' }, { status: 404 })
  }

  if (normalizarPlano(lawyer.plan) === 'trial') {
    return Response.json(
      {
        error: 'apenas_planos_pagos',
        message: 'Pacotes avulsos estão disponíveis apenas em planos pagos. Faça upgrade primeiro.',
      },
      { status: 403 },
    )
  }

  const nome = String(body.nome || lawyer.name || '').trim()
  const email = String(body.email || lawyer.email || '').trim()
  const cpf = String(body.cpf || lawyer.cpf || '').replace(/\D/g, '')
  const celular = String(
    body.celular || lawyer.whatsapp || lawyer.phone || '',
  ).replace(/\D/g, '')

  if (!process.env.ABACATEPAY_API_KEY) {
    return Response.json({ error: 'pagamento_nao_configurado' }, { status: 503 })
  }

  try {
    const res = await fetch('https://api.abacatepay.com/v1/billing/create', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.ABACATEPAY_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: Math.round(pacote.precoBrl * 100),
        description: `Marple — Pacote ${pacote.label}`,
        expiresIn: 1800,
        methods: ['PIX', 'CREDIT_CARD'],
        metadata: {
          lawyer_id: lawyer.id,
          tipo: 'pacote_cota',
          pacote_id: pacote.id,
          cota_tipo: pacote.tipo,
          quantidade: pacote.quantidade,
        },
        customer: {
          name: nome || 'Advogado',
          cellphone: celular || '11999999999',
          email: email || 'noreply@marple.app',
          taxId: cpf || '00000000000',
        },
      }),
    })

    const data = await res.json()
    return Response.json({
      qrCode: data.pixQrCode || data.data?.brCode || '',
      billingId: data.id || data.data?.id || '',
      checkoutUrl: data.url || data.data?.url || '',
      pacote,
      precoBrl: pacote.precoBrl,
    })
  } catch {
    return Response.json({ error: 'erro_cobranca' }, { status: 500 })
  }
}
