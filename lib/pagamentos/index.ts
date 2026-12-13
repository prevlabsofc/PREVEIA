/**
 * Facade de pagamentos — escolhe provedor por flags de ambiente.
 * CHECKOUT_PROVEDOR=asaas|stripe (default asaas)
 * PAGAMENTO_PIX_PROVEDOR=infinitepay|asaas (default infinitepay)
 */

import { asaasProvedor, asaasConfigurado } from '@/lib/pagamentos/asaas'
import {
  infinitePayProvedor,
  infinitePayConfigurado,
} from '@/lib/pagamentos/infinitepay'
import type {
  CobrarAvulsoInput,
  CobrarAvulsoResultado,
  CriarAssinaturaInput,
  CriarAssinaturaResultado,
  GerarPixInput,
  GerarPixResultado,
  ProvedorPagamento,
} from '@/lib/pagamentos/types'
import {
  checkoutProvedorAtual,
  pixProvedorAtual,
} from '@/lib/pagamentos/types'

export * from '@/lib/pagamentos/types'
export * from '@/lib/pagamentos/precos'
export {
  asaasProvedor,
  asaasConfigurado,
  sanitizarParaLog,
} from '@/lib/pagamentos/asaas'
export {
  infinitePayProvedor,
  infinitePayConfigurado,
  infinitePayPaymentCheck,
} from '@/lib/pagamentos/infinitepay'
export {
  registrarPagamentoEAtivar,
  parseExternalReference,
} from '@/lib/pagamentos/ativacao'
export {
  processarCronCobrancaPix,
  renovarAssinaturaAposPagamento,
  calcularProximoPeriodoPago,
  currentPeriodEndComGrace,
} from '@/lib/pagamentos/renovacao'
export {
  PIX_DIAS_GRACE,
  PIX_DIAS_ANTES_VENCIMENTO,
  PIX_DIAS_LEMBRETE_APOS_VENCIMENTO,
  DESCONTO_ANUAL_PCT,
  REGRA_CANCELAMENTO_ASSINATURA,
  INDICACAO_DIAS_ARREPENDIMENTO,
  INDICACAO_RECOMPENSA,
  INDICACAO_LIMITE_RECOMPENSAS_MES,
  rotuloDescontoAnual,
  linkIndicacao,
  appBaseUrl,
} from '@/lib/pagamentos/constantes'

export function provedorCheckout(): ProvedorPagamento {
  const flag = checkoutProvedorAtual()
  if (flag === 'stripe') {
    // Stripe permanece nas rotas legadas; checkout novo usa Asaas.
    return asaasProvedor
  }
  return asaasProvedor
}

export function provedorPix(): ProvedorPagamento {
  if (pixProvedorAtual() === 'infinitepay') return infinitePayProvedor
  return asaasProvedor
}

export async function criarAssinatura(
  input: CriarAssinaturaInput,
): Promise<CriarAssinaturaResultado> {
  if (!asaasConfigurado() && checkoutProvedorAtual() === 'asaas') {
    return { ok: false, error: 'ASAAS_API_KEY não configurada', codigo: 'config' }
  }
  return provedorCheckout().criarAssinatura(input)
}

export async function cobrarAvulso(
  input: CobrarAvulsoInput,
): Promise<CobrarAvulsoResultado> {
  if (!asaasConfigurado()) {
    return { ok: false, error: 'ASAAS_API_KEY não configurada', codigo: 'config' }
  }
  return provedorCheckout().cobrarAvulso(input)
}

export async function gerarPix(
  input: GerarPixInput,
): Promise<GerarPixResultado> {
  const pix = provedorPix()
  if (pix.nome === 'asaas' && !asaasConfigurado()) {
    return { ok: false, error: 'ASAAS_API_KEY não configurada', codigo: 'config' }
  }
  if (pix.nome === 'infinitepay' && !infinitePayConfigurado()) {
    return {
      ok: false,
      error: 'InfinitePay não configurado (INFINITEPAY_API_KEY / HANDLE)',
      codigo: 'config',
    }
  }
  return pix.gerarPix(input)
}

export async function consultarPagamento(paymentId: string) {
  // Pix InfinitePay: order_nsu — confirmação via webhook/payment_check
  if (pixProvedorAtual() === 'infinitepay' && !paymentId.startsWith('pay_')) {
    return infinitePayProvedor.consultarPagamento(paymentId)
  }
  return provedorCheckout().consultarPagamento(paymentId)
}
