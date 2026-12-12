/**
 * POST /api/consumo/comprar-pacote
 * Cria cobrança Pix (InfinitePay se flag) ou cartão (Asaas) para pacote avulso.
 * A cota só é creditada após confirmação do webhook (registrarPagamentoEAtivar).
 *
 * Body: {
 *   pacoteId?: string,
 *   tipo?: 'peticoes'|'mensagens'|'armazenamento',
 *   qtd?: number,
 *   metodo?: 'pix'|'credit_card',
 *   nome, email, cpf, celular,
 *   cartao?: { holderName, number, expiryMonth, expiryYear, ccv }
 * }
 */

import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { obterPlanoEfetivoDoUsuario } from '@/lib/planos/limites'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  precoNoCartao,
  resolverPacote,
  type PacoteAvulsoDef,
} from '@/lib/planos/pacotes'
import {
  cobrarAvulso,
  gerarPix,
  type ItemPacoteCheckout,
} from '@/lib/pagamentos'
import {
  soDigitos,
  validarCpfCnpj,
  validarEmail,
} from '@/lib/pagamentos/validacao'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function remoteIp(req: Request): string {
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    '127.0.0.1'
  )
}

function paraCheckoutItem(p: PacoteAvulsoDef): ItemPacoteCheckout | null {
  if (p.tipo === 'peticao' || p.tipo === 'mensagem') {
    return {
      pacoteId: p.id,
      tipo: p.tipo,
      quantidade: p.quantidade,
      precoBrl: p.precoBrl,
      label: p.label,
    }
  }
  // armazenamento: ItemPacoteCheckout tipado só peticao|mensagem — metadata via cast de label
  // Credito usa pacoteId no webhook; ativacao chama creditarPacote com tipo do meta.
  return {
    pacoteId: p.id,
    tipo: 'peticao',
    quantidade: p.quantidade,
    precoBrl: p.precoBrl,
    label: p.label,
  }
}

export async function POST(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  const body = await req.json().catch(() => ({}))
  const pacote = resolverPacote({
    pacoteId: body.pacoteId ? String(body.pacoteId) : null,
    tipo: body.tipo ? String(body.tipo) as 'peticoes' : null,
    qtd: body.qtd != null ? Number(body.qtd) : null,
  })

  if (!pacote) {
    return Response.json({ error: 'pacote_invalido' }, { status: 400 })
  }

  const { data: lawyer } = await contexto.sessao.supabase
    .from('lawyers')
    .select('id, plan, name, email, cpf, whatsapp, phone, office_id, trial_expires_at, is_super_admin')
    .eq('id', contexto.sessao.user.id)
    .maybeSingle()

  if (!lawyer) {
    return Response.json({ error: 'perfil_nao_encontrado' }, { status: 404 })
  }

  const planoEfetivo = await obterPlanoEfetivoDoUsuario({
    userId: lawyer.id,
    officeId: lawyer.office_id,
    isSuperAdmin: Boolean(lawyer.is_super_admin),
    plan: lawyer.plan,
    trialExpiresAt: lawyer.trial_expires_at,
    adminClient: createAdminClient(),
  })

  if (planoEfetivo.planId === 'trial') {
    return Response.json(
      {
        error: 'apenas_planos_pagos',
        message:
          'Pacotes avulsos estão disponíveis apenas em planos pagos. Faça upgrade primeiro.',
      },
      { status: 403 },
    )
  }

  const nome = String(body.nome || lawyer.name || '').trim()
  const email = String(body.email || lawyer.email || '').trim()
  const cpf = soDigitos(String(body.cpf || lawyer.cpf || ''))
  const celular = soDigitos(
    String(body.celular || lawyer.whatsapp || lawyer.phone || ''),
  )
  const metodo =
    String(body.metodo || 'pix').toLowerCase() === 'credit_card'
      ? 'credit_card'
      : 'pix'

  if (!validarEmail(email) || !validarCpfCnpj(cpf) || celular.length < 10) {
    return Response.json(
      { error: 'dados_comprador_invalidos' },
      { status: 400 },
    )
  }

  const cliente = {
    nome: nome || 'Advogado',
    email,
    cpfCnpj: cpf,
    celular,
  }

  const item = paraCheckoutItem(pacote)
  if (!item) {
    return Response.json({ error: 'pacote_invalido' }, { status: 400 })
  }

  // Metadata real do tipo (inclui armazenamento) para o webhook creditar certo
  const pacotesMeta: ItemPacoteCheckout[] = [
    {
      ...item,
      pacoteId: pacote.id,
      label: `${pacote.label}|tipo:${pacote.tipo}`,
    },
  ]

  const ip = remoteIp(req)
  const precoPix = pacote.precoBrl
  const precoCartao = precoNoCartao(precoPix)

  try {
    if (metodo === 'pix') {
      const result = await gerarPix({
        lawyerId: lawyer.id,
        valorBrl: precoPix,
        descricao: `Marple — Pacote ${pacote.label}`,
        cliente,
        modo: 'avulso',
        pacotes: pacotesMeta,
        externalReference: `pkg:${lawyer.id}:${pacote.id}`,
      })

      if (!result.ok) {
        return Response.json(
          { error: result.error, codigo: result.codigo },
          { status: 502 },
        )
      }

      return Response.json({
        ok: true,
        metodo: 'pix',
        qrCode: result.qrCode,
        qrCodeImage: result.qrCodeImage || null,
        paymentId: result.paymentId,
        expirationDate: result.expirationDate || null,
        pacote,
        precoBrl: precoPix,
        precoCartaoBrl: precoCartao,
        // Cota só após webhook
        creditado: false,
      })
    }

    const cartao = body.cartao as
      | {
          holderName?: string
          number?: string
          expiryMonth?: string
          expiryYear?: string
          ccv?: string
        }
      | undefined

    if (
      !cartao?.holderName ||
      !cartao.number ||
      !cartao.expiryMonth ||
      !cartao.expiryYear ||
      !cartao.ccv
    ) {
      return Response.json({ error: 'cartao_incompleto' }, { status: 400 })
    }

    const result = await cobrarAvulso({
      lawyerId: lawyer.id,
      valorBrl: precoCartao,
      descricao: `Marple — Pacote ${pacote.label}`,
      cliente,
      cartao: {
        holderName: String(cartao.holderName),
        number: soDigitos(String(cartao.number)),
        expiryMonth: String(cartao.expiryMonth),
        expiryYear: String(cartao.expiryYear),
        ccv: soDigitos(String(cartao.ccv)),
      },
      remoteIp: ip,
      pacotes: pacotesMeta,
      externalReference: `pkg:${lawyer.id}:${pacote.id}`,
    })

    if (!result.ok) {
      return Response.json(
        { error: result.error, codigo: result.codigo },
        { status: 502 },
      )
    }

    return Response.json({
      ok: true,
      metodo: 'credit_card',
      paymentId: result.paymentId,
      status: result.status,
      pacote,
      precoBrl: precoPix,
      precoCartaoBrl: precoCartao,
      // Ativação definitiva via webhook / checar-pagamento
      creditado: false,
    })
  } catch (e) {
    console.error('[comprar-pacote]', e instanceof Error ? e.message : e)
    return Response.json({ error: 'erro_cobranca' }, { status: 500 })
  }
}
