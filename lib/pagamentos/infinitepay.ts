/**
 * Adaptador InfinitePay (Pix) — preparado e desligado por flag
 * PAGAMENTO_PIX_PROVEDOR=infinitepay.
 * Implementação completa quando as credenciais estiverem definidas.
 */

import type {
  CobrarAvulsoInput,
  CobrarAvulsoResultado,
  CriarAssinaturaInput,
  CriarAssinaturaResultado,
  GerarPixInput,
  GerarPixResultado,
  ProvedorPagamento,
  WebhookResultado,
} from '@/lib/pagamentos/types'

const DESLIGADO =
  'InfinitePay Pix ainda não está ativo. Use PAGAMENTO_PIX_PROVEDOR=asaas.'

export const infinitePayProvedor: ProvedorPagamento = {
  nome: 'infinitepay',

  async criarAssinatura(_input: CriarAssinaturaInput): Promise<CriarAssinaturaResultado> {
    return { ok: false, error: DESLIGADO, codigo: 'infinitepay_desligado' }
  },

  async cobrarAvulso(_input: CobrarAvulsoInput): Promise<CobrarAvulsoResultado> {
    return { ok: false, error: DESLIGADO, codigo: 'infinitepay_desligado' }
  },

  async gerarPix(_input: GerarPixInput): Promise<GerarPixResultado> {
    // Stub: quando ativar, integrar API InfinitePay aqui.
    if (!process.env.INFINITEPAY_API_KEY?.trim()) {
      return { ok: false, error: DESLIGADO, codigo: 'infinitepay_desligado' }
    }
    return { ok: false, error: DESLIGADO, codigo: 'infinitepay_desligado' }
  },

  async consultarPagamento(_paymentId: string) {
    return { paid: false, status: 'DISABLED' }
  },

  async processarWebhook(_req: Request, _body: unknown): Promise<WebhookResultado> {
    return { ok: false, error: DESLIGADO }
  },
}
