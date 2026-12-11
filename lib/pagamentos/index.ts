/**
 * Facade de pagamentos — escolhe provedor por flags de ambiente.
 * CHECKOUT_PROVEDOR=asaas|stripe (default asaas)
 * PAGAMENTO_PIX_PROVEDOR=asaas|infinitepay (default asaas)
 */

import { asaasProvedor, asaasConfigurado } from '@/lib/pagamentos/asaas'
import { infinitePayProvedor } from '@/lib/pagamentos/infinitepay'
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
export { asaasProvedor, asaasConfigurado } from '@/lib/pagamentos/asaas'
export { infinitePayProvedor } from '@/lib/pagamentos/infinitepay'
export {
  registrarPagamentoEAtivar,
  parseExternalReference,
} from '@/lib/pagamentos/ativacao'

export function provedorCheckout(): ProvedorPagamento {
  const flag = checkoutProvedorAtual()
  if (flag === 'stripe') {
    // Stripe permanece nas rotas legadas; checkout novo usa Asaas.
    // Se alguém forçar stripe aqui, ainda devolvemos Asaas com aviso via env.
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
  return pix.gerarPix(input)
}

export async function consultarPagamento(paymentId: string) {
  return provedorCheckout().consultarPagamento(paymentId)
}
