/**
 * Adaptador InfinitePay (Pix via Checkout Integrado).
 * Sem assinatura recorrente na API — renovação via cron + link avulso.
 * Sem sandbox: links são reais (mín. R$ 1,00). Confirmar sempre via payment_check.
 *
 * Env: INFINITEPAY_API_KEY (inchk_…), INFINITEPAY_HANDLE (tag sem $).
 * Flag: PAGAMENTO_PIX_PROVEDOR=infinitepay
 */

import type {
  CobrarAvulsoInput,
  CobrarAvulsoResultado,
  CriarAssinaturaInput,
  CriarAssinaturaResultado,
  DadosCliente,
  GerarPixInput,
  GerarPixResultado,
  ProvedorPagamento,
  WebhookResultado,
} from '@/lib/pagamentos/types'
import { appBaseUrl } from '@/lib/pagamentos/constantes'

const API_BASE = 'https://api.checkout.infinitepay.io'

function apiKey(): string | null {
  return process.env.INFINITEPAY_API_KEY?.trim() || null
}

function handle(): string | null {
  const h = process.env.INFINITEPAY_HANDLE?.trim()
  return h ? h.replace(/^\$/, '') : null
}

export function infinitePayConfigurado(): boolean {
  return Boolean(apiKey() || handle())
}

function soDigitos(v: string): string {
  return String(v || '').replace(/\D/g, '')
}

function phoneE164(celular: string): string {
  const d = soDigitos(celular)
  if (d.startsWith('55')) return `+${d}`
  return `+55${d}`
}

type LinkResponse = {
  url?: string
  checkout_url?: string
  link?: string
  slug?: string
  invoice_slug?: string
  order_nsu?: string
  message?: string
  error?: string
}

async function criarLink(opts: {
  orderNsu: string
  valorCentavos: number
  descricao: string
  cliente: DadosCliente
  redirectPath?: string
}): Promise<
  | { ok: true; url: string; slug: string | null; orderNsu: string }
  | { ok: false; error: string }
> {
  const key = apiKey()
  const h = handle()
  if (!key && !h) {
    return {
      ok: false,
      error: 'INFINITEPAY_API_KEY ou INFINITEPAY_HANDLE ausente',
    }
  }

  const webhookUrl =
    process.env.INFINITEPAY_WEBHOOK_URL?.trim() ||
    `${appBaseUrl()}/api/webhook-infinitepay`

  const body: Record<string, unknown> = {
    order_nsu: opts.orderNsu,
    items: [
      {
        quantity: 1,
        price: opts.valorCentavos,
        description: opts.descricao.slice(0, 120),
      },
    ],
    customer: {
      name: opts.cliente.nome,
      email: opts.cliente.email,
      phone_number: phoneE164(opts.cliente.celular),
    },
    redirect_url: `${appBaseUrl()}${opts.redirectPath || '/checkout/obrigado'}`,
    webhook_url: webhookUrl,
    webhook: {
      url: webhookUrl,
      events: ['paid', 'refunded', 'canceled', 'payment_failed'],
    },
  }

  if (!key && h) body.handle = h

  if (key) {
    body.options = {
      single_payment: true,
      payment_methods_enabled: ['credit_card', 'pix'],
      require_delivery_address: false,
    }
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }
  if (key) headers['X-Api-Key'] = key

  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), 60_000)
  try {
    const res = await fetch(`${API_BASE}/links`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: ctrl.signal,
    })
    const data = (await res.json().catch(() => ({}))) as LinkResponse
    if (!res.ok) {
      return {
        ok: false,
        error: data.message || data.error || `InfinitePay HTTP ${res.status}`,
      }
    }
    const url = data.url || data.checkout_url || data.link || ''
    if (!url) {
      return { ok: false, error: 'InfinitePay não retornou URL do checkout' }
    }
    return {
      ok: true,
      url,
      slug: data.slug || data.invoice_slug || null,
      orderNsu: data.order_nsu || opts.orderNsu,
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'erro_infinitepay'
    return { ok: false, error: msg }
  } finally {
    clearTimeout(t)
  }
}

export async function infinitePayPaymentCheck(opts: {
  orderNsu: string
  transactionNsu: string
  slug: string
}): Promise<{ paid: boolean; amount?: number; capture_method?: string; raw?: unknown }> {
  const key = apiKey()
  const h = handle()
  if (!h && !key) return { paid: false }

  const body: Record<string, string> = {
    order_nsu: opts.orderNsu,
    transaction_nsu: opts.transactionNsu,
    slug: opts.slug,
  }
  if (h) body.handle = h

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }
  if (key) headers['X-Api-Key'] = key

  const res = await fetch(`${API_BASE}/payment_check`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  })
  const data = (await res.json().catch(() => ({}))) as {
    success?: boolean
    paid?: boolean
    amount?: number
    capture_method?: string
  }
  return {
    paid: Boolean(data.paid),
    amount: data.amount,
    capture_method: data.capture_method,
    raw: data,
  }
}

export const infinitePayProvedor: ProvedorPagamento = {
  nome: 'infinitepay',

  async criarAssinatura(
    _input: CriarAssinaturaInput,
  ): Promise<CriarAssinaturaResultado> {
    return {
      ok: false,
      error:
        'InfinitePay não oferece assinatura recorrente. Use cartão (Asaas) ou Pix avulso + cron.',
      codigo: 'infinitepay_sem_recorrencia',
    }
  },

  async cobrarAvulso(
    input: CobrarAvulsoInput,
  ): Promise<CobrarAvulsoResultado> {
    // Avulso no InfinitePay = link de pagamento (cliente paga na página deles).
    const orderNsu =
      input.externalReference || `pkg:${input.lawyerId}:${Date.now()}`
    const link = await criarLink({
      orderNsu,
      valorCentavos: Math.round(input.valorBrl * 100),
      descricao: input.descricao,
      cliente: input.cliente,
      redirectPath: '/checkout/obrigado?tipo=pacote',
    })
    if (!link.ok) return { ok: false, error: link.error, codigo: 'infinitepay_link' }

    return {
      ok: true,
      paymentId: orderNsu,
      customerId: input.lawyerId,
      status: 'PENDING',
      creditCardToken: null,
    }
  },

  async gerarPix(input: GerarPixInput): Promise<GerarPixResultado> {
    if (!infinitePayConfigurado()) {
      return {
        ok: false,
        error: 'InfinitePay não configurado (INFINITEPAY_API_KEY / HANDLE)',
        codigo: 'infinitepay_config',
      }
    }

    const orderNsu =
      input.externalReference ||
      `${input.modo === 'assinatura' ? 'subpix' : 'pix'}:${input.lawyerId}:${Date.now()}`

    const redirect =
      input.modo === 'assinatura' && input.plano
        ? `/checkout/obrigado?plano=${encodeURIComponent(input.plano)}&ciclo=${input.ciclo || 'mensal'}`
        : '/checkout/obrigado?tipo=pacote'

    const link = await criarLink({
      orderNsu,
      valorCentavos: Math.round(input.valorBrl * 100),
      descricao: input.descricao,
      cliente: input.cliente,
      redirectPath: redirect,
    })

    if (!link.ok) {
      return { ok: false, error: link.error, codigo: 'infinitepay_pix' }
    }

    // InfinitePay não devolve QR/copia-e-cola — só o link do checkout.
    // qrCode recebe a URL para o QRCodeSVG da UI e para copiar.
    return {
      ok: true,
      paymentId: orderNsu,
      customerId: input.lawyerId,
      subscriptionId: null,
      qrCode: link.url,
      paymentUrl: link.url,
      qrCodeImage: null,
      expirationDate: null,
      status: 'PENDING',
      invoiceSlug: link.slug,
    }
  },

  async consultarPagamento(paymentId: string) {
    // Sem transaction_nsu/slug não dá para confirmar — status fica pendente
    // até o webhook. paymentId aqui é o order_nsu.
    void paymentId
    return { paid: false, status: 'PENDING' }
  },

  async processarWebhook(_req: Request, _body: unknown): Promise<WebhookResultado> {
    // Processamento completo em app/api/webhook-infinitepay
    return { ok: true, processado: true }
  },
}
