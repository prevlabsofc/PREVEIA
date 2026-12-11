/**
 * POST /api/checkout/pix — gera cobrança Pix (assinatura ou pacote).
 */

import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import { gerarPix, type ItemPacoteCheckout } from '@/lib/pagamentos'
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
import { tryCreateAdminClient } from '@/lib/supabase/admin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function parsePacotes(raw: unknown): ItemPacoteCheckout[] {
  if (!Array.isArray(raw)) return []
  const out: ItemPacoteCheckout[] = []
  for (const item of raw) {
    const o = item as Record<string, unknown>
    const pacote = resolverPacote({
      pacoteId: o.pacoteId ? String(o.pacoteId) : null,
      tipo: o.tipo ? (String(o.tipo) as 'peticoes') : null,
      qtd: o.quantidade != null ? Number(o.quantidade) : Number(o.qtd),
    })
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
  const modo = String(body.modo || 'assinatura')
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

  const cliente = {
    nome,
    email,
    cpfCnpj,
    celular,
    postalCode: body.postalCode ? String(body.postalCode) : undefined,
    addressNumber: body.addressNumber ? String(body.addressNumber) : undefined,
  }

  const valorPacotes = pacotes.reduce((s, p) => s + p.precoBrl, 0)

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

      const result = await gerarPix({
        lawyerId: sessao.user.id,
        valorBrl: valorPacotes,
        descricao: `Marple — ${pacotes.map((p) => p.label).join(', ')}`,
        cliente,
        modo: 'avulso',
        pacotes,
        externalReference: `pkg:${sessao.user.id}`,
      })

      if (!result.ok) {
        return Response.json({ error: result.error }, { status: 502 })
      }

      await persistirPendente({
        lawyerId: sessao.user.id,
        paymentId: result.paymentId,
        customerId: result.customerId,
        subscriptionId: result.subscriptionId,
        valorCentavos: Math.round(valorPacotes * 100),
        tipo: 'pacote',
        pacotes,
        cupom,
      })

      return Response.json({
        ok: true,
        paymentId: result.paymentId,
        qrCode: result.qrCode,
        qrCodeImage: result.qrCodeImage,
        expirationDate: result.expirationDate,
        status: result.status,
      })
    }

    const plano = normalizarPlano(planoRaw)
    if (!PLANOS_COMERCIAIS.includes(plano)) {
      return Response.json({ error: 'Plano inválido' }, { status: 400 })
    }

    const valorPlano = precoDoCiclo(plano, ciclo)
    // Pix da assinatura cobre só o plano; pacotes em cobrança avulsa separada
    // (simplificação: soma no mesmo Pix avulso se houver só pacotes+plano → um Pix total avulso
    //  para first payment; assinatura Pix gera cobranças futuras do plano).
    const valorPix = valorPlano + valorPacotes

    const result = await gerarPix({
      lawyerId: sessao.user.id,
      valorBrl: valorPix,
      descricao: `Marple — Plano ${plano} (${ciclo})${
        pacotes.length ? ` + pacotes` : ''
      }`,
      cliente,
      modo: 'assinatura',
      plano,
      ciclo,
      pacotes,
      externalReference: `subpix:${sessao.user.id}:${plano}`,
    })

    if (!result.ok) {
      return Response.json({ error: result.error }, { status: 502 })
    }

    await persistirPendente({
      lawyerId: sessao.user.id,
      paymentId: result.paymentId,
      customerId: result.customerId,
      subscriptionId: result.subscriptionId,
      valorCentavos: Math.round(valorPix * 100),
      tipo: pacotes.length ? 'assinatura_com_pacotes' : 'assinatura',
      plano,
      ciclo,
      pacotes,
      cupom,
    })

    return Response.json({
      ok: true,
      paymentId: result.paymentId,
      subscriptionId: result.subscriptionId,
      qrCode: result.qrCode,
      qrCodeImage: result.qrCodeImage,
      expirationDate: result.expirationDate,
      status: result.status,
    })
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'erro_pix'
    return Response.json({ error: msg }, { status: 500 })
  }
}

async function persistirPendente(opts: {
  lawyerId: string
  paymentId: string
  customerId: string
  subscriptionId?: string | null
  valorCentavos: number
  tipo: 'assinatura' | 'pacote' | 'assinatura_com_pacotes'
  plano?: string
  ciclo?: string
  pacotes: ItemPacoteCheckout[]
  cupom: string | null
}) {
  const admin = tryCreateAdminClient()
  if (!admin) return
  await admin.from('checkout_pagamentos').upsert(
    {
      lawyer_id: opts.lawyerId,
      provedor: 'asaas',
      provedor_payment_id: opts.paymentId,
      provedor_subscription_id: opts.subscriptionId || null,
      provedor_customer_id: opts.customerId,
      tipo: opts.tipo,
      plano: opts.plano || null,
      ciclo: opts.ciclo || null,
      metodo: 'pix',
      status: 'pendente',
      valor_centavos: opts.valorCentavos,
      pacotes: opts.pacotes,
      cupom: opts.cupom,
      metadata: {
        lawyerId: opts.lawyerId,
        tipo: opts.tipo,
        plano: opts.plano,
        ciclo: opts.ciclo,
        pacotes: opts.pacotes,
        cupom: opts.cupom,
      },
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'provedor,provedor_payment_id' },
  )
}
