/**
 * POST /api/checkout/finalizar
 * Cartão: cria assinatura e/ou cobrança avulsa via Asaas.
 * Nunca loga número/CVV.
 */

import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import {
  cobrarAvulso,
  criarAssinatura,
  precoCartaoComTaxa,
  registrarPagamentoEAtivar,
  type ItemPacoteCheckout,
} from '@/lib/pagamentos'
import {
  normalizarPlano,
  PLANOS_COMERCIAIS,
  precoDoCiclo,
  type CicloCobranca,
} from '@/lib/planos/limites'
import { resolverPacote } from '@/lib/planos/pacotes'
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

function parsePacotes(raw: unknown): ItemPacoteCheckout[] {
  if (!Array.isArray(raw)) return []
  const out: ItemPacoteCheckout[] = []
  for (const item of raw) {
    const o = item as Record<string, unknown>
    const pacote =
      resolverPacote({
        pacoteId: o.pacoteId ? String(o.pacoteId) : null,
        tipo: o.tipo ? (String(o.tipo) as 'peticoes') : null,
        qtd: o.quantidade != null ? Number(o.quantidade) : Number(o.qtd),
      }) ||
      (o.pacoteId
        ? resolverPacote({ pacoteId: String(o.pacoteId) })
        : null)
    if (pacote) {
      out.push({
        pacoteId: pacote.id,
        tipo: pacote.tipo === 'peticao' ? 'peticao' : 'mensagem',
        quantidade: pacote.quantidade,
        precoBrl: pacote.precoBrl,
        label: pacote.label,
      })
    }
  }
  return out
}

export async function POST(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) {
    return Response.json({ error: 'Não autenticado' }, { status: 401 })
  }

  const body = await req.json().catch(() => ({}))
  const modo = String(body.modo || 'assinatura') // assinatura | pacote
  const planoRaw = String(body.plano || '')
  const ciclo = (String(body.ciclo || 'mensal') === 'anual'
    ? 'anual'
    : 'mensal') as CicloCobranca
  const pacotes = parsePacotes(body.pacotes)
  const cupom = body.cupom ? String(body.cupom) : null

  const nome = String(body.nome || '').trim()
  const email = String(body.email || '').trim()
  const cpfCnpj = soDigitos(String(body.cpfCnpj || body.cpf || ''))
  const celular = soDigitos(String(body.celular || ''))

  if (!nome || !validarEmail(email) || !validarCpfCnpj(cpfCnpj) || celular.length < 10) {
    return Response.json(
      { error: 'Dados do comprador inválidos' },
      { status: 400 },
    )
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
    return Response.json({ error: 'Dados do cartão incompletos' }, { status: 400 })
  }

  const cliente = {
    nome,
    email,
    cpfCnpj,
    celular,
    postalCode: body.postalCode ? String(body.postalCode) : undefined,
    addressNumber: body.addressNumber ? String(body.addressNumber) : undefined,
  }

  const dadosCartao = {
    holderName: String(cartao.holderName),
    number: soDigitos(String(cartao.number)),
    expiryMonth: String(cartao.expiryMonth),
    expiryYear: String(cartao.expiryYear),
    ccv: soDigitos(String(cartao.ccv)),
  }

  const valorPacotesPix = pacotes.reduce((s, p) => s + p.precoBrl, 0)
  const valorPacotesCartao = precoCartaoComTaxa(valorPacotesPix)
  const ip = remoteIp(req)

  try {
    if (modo === 'pacote' || planoRaw === 'pacote') {
      if (!pacotes.length) {
        return Response.json({ error: 'Nenhum pacote selecionado' }, { status: 400 })
      }

      const { data: lawyer } = await sessao.supabase
        .from('lawyers')
        .select('plan')
        .eq('id', sessao.user.id)
        .maybeSingle()

      if (normalizarPlano(lawyer?.plan) === 'trial') {
        return Response.json(
          {
            error: 'apenas_planos_pagos',
            message: 'Pacotes avulsos exigem um plano pago ativo.',
          },
          { status: 403 },
        )
      }

      const result = await cobrarAvulso({
        lawyerId: sessao.user.id,
        valorBrl: valorPacotesCartao,
        descricao: `Marple — Pacotes: ${pacotes.map((p) => p.label).join(', ')}`,
        cliente,
        cartao: dadosCartao,
        remoteIp: ip,
        pacotes,
        externalReference: `pkg:${sessao.user.id}`,
      })

      if (!result.ok) {
        return Response.json({ error: result.error }, { status: 502 })
      }

      const paid =
        result.status === 'CONFIRMED' ||
        result.status === 'RECEIVED' ||
        result.status === 'RECEIVED_IN_CASH'

      await registrarPagamentoEAtivar({
        provedor: 'asaas',
        paymentId: result.paymentId,
        customerId: result.customerId,
        status: paid ? 'CONFIRMED' : result.status,
        valorCentavos: Math.round(valorPacotesCartao * 100),
        metodo: 'credit_card',
        meta: {
          lawyerId: sessao.user.id,
          tipo: 'pacote',
          pacotes,
          cupom,
        },
      })

      return Response.json({
        ok: true,
        paymentId: result.paymentId,
        status: result.status,
        paid,
        redirect: paid ? '/checkout/obrigado?tipo=pacote' : undefined,
      })
    }

    const plano = normalizarPlano(planoRaw)
    if (!PLANOS_COMERCIAIS.includes(plano)) {
      return Response.json({ error: 'Plano inválido' }, { status: 400 })
    }

    const valorPlanoPix = precoDoCiclo(plano, ciclo)
    const valorPlanoCartao = precoCartaoComTaxa(valorPlanoPix)
    const valorPacotesCartaoBump = pacotes.length
      ? precoCartaoComTaxa(valorPacotesPix)
      : 0
    const valorTotalCartao = valorPlanoCartao + valorPacotesCartaoBump

    const result = await criarAssinatura({
      lawyerId: sessao.user.id,
      plano,
      ciclo,
      valorBrl: valorPlanoCartao,
      cliente,
      cartao: dadosCartao,
      remoteIp: ip,
      parcelas: ciclo === 'anual' ? Number(body.parcelas) || 1 : 1,
      pacotes,
      cupom,
      externalReference: `sub:${sessao.user.id}:${plano}`,
    })

    if (!result.ok) {
      return Response.json({ error: result.error }, { status: 502 })
    }

    // Cobrança avulsa dos order bumps (não renovam) — preço cartão
    if (pacotes.length > 0) {
      const avulso = await cobrarAvulso({
        lawyerId: sessao.user.id,
        valorBrl: valorPacotesCartaoBump,
        descricao: `Marple — Pacotes extras`,
        cliente,
        creditCardToken: result.creditCardToken || undefined,
        cartao: result.creditCardToken ? undefined : dadosCartao,
        remoteIp: ip,
        pacotes,
        externalReference: `pkg:${sessao.user.id}:${result.subscriptionId}`,
      })
      if (avulso.ok) {
        await registrarPagamentoEAtivar({
          provedor: 'asaas',
          paymentId: avulso.paymentId,
          customerId: avulso.customerId,
          subscriptionId: result.subscriptionId,
          status: avulso.status,
          valorCentavos: Math.round(valorPacotesCartaoBump * 100),
          metodo: 'credit_card',
          meta: {
            lawyerId: sessao.user.id,
            tipo: 'pacote',
            pacotes,
            cupom,
          },
        })
      }
    }

    // Ativa plano se a assinatura já gerou cobrança confirmada
    const paymentId = result.paymentId || result.subscriptionId
    await registrarPagamentoEAtivar({
      provedor: 'asaas',
      paymentId,
      subscriptionId: result.subscriptionId,
      customerId: result.customerId,
      status: result.status === 'ACTIVE' ? 'CONFIRMED' : result.status,
      valorCentavos: Math.round(valorTotalCartao * 100),
      metodo: 'credit_card',
      meta: {
        lawyerId: sessao.user.id,
        tipo: pacotes.length ? 'assinatura_com_pacotes' : 'assinatura',
        plano,
        ciclo,
        pacotes,
        cupom,
      },
    })

    return Response.json({
      ok: true,
      subscriptionId: result.subscriptionId,
      paymentId: result.paymentId,
      status: result.status,
      paid: result.status === 'ACTIVE',
      redirect: `/checkout/obrigado?plano=${plano}&ciclo=${ciclo}`,
    })
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'erro_checkout'
    return Response.json({ error: msg }, { status: 500 })
  }
}
