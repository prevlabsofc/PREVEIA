/**
 * Interface única de pagamentos (assinatura + avulso + Pix + webhook).
 */

export type CicloAssinatura = 'mensal' | 'anual'
export type MetodoPagamento = 'credit_card' | 'pix'
export type ProvedorCheckout = 'asaas' | 'stripe'
export type ProvedorPix = 'asaas' | 'infinitepay'

export type DadosCliente = {
  nome: string
  email: string
  cpfCnpj: string
  celular: string
  postalCode?: string
  addressNumber?: string
}

/** Dados de cartão — só transitam em memória no servidor; nunca persistir/logar. */
export type DadosCartao = {
  holderName: string
  number: string
  expiryMonth: string
  expiryYear: string
  ccv: string
}

export type ItemPacoteCheckout = {
  pacoteId: string
  tipo: 'peticao' | 'mensagem'
  quantidade: number
  precoBrl: number
  label: string
}

export type CriarAssinaturaInput = {
  lawyerId: string
  plano: string
  ciclo: CicloAssinatura
  valorBrl: number
  cliente: DadosCliente
  cartao?: DadosCartao
  creditCardToken?: string
  remoteIp: string
  parcelas?: number
  pacotes?: ItemPacoteCheckout[]
  cupom?: string | null
  externalReference?: string
}

export type CriarAssinaturaResultado = {
  ok: true
  subscriptionId: string
  customerId: string
  paymentId?: string | null
  creditCardToken?: string | null
  status: string
  raw?: unknown
} | {
  ok: false
  error: string
  codigo?: string
}

export type CobrarAvulsoInput = {
  lawyerId: string
  valorBrl: number
  descricao: string
  cliente: DadosCliente
  cartao?: DadosCartao
  creditCardToken?: string
  remoteIp: string
  pacotes: ItemPacoteCheckout[]
  externalReference?: string
}

export type CobrarAvulsoResultado = {
  ok: true
  paymentId: string
  customerId: string
  status: string
  creditCardToken?: string | null
} | {
  ok: false
  error: string
  codigo?: string
}

export type GerarPixInput = {
  lawyerId: string
  valorBrl: number
  descricao: string
  cliente: DadosCliente
  /** Assinatura recorrente via Pix (primeira cobrança) ou avulso. */
  modo: 'assinatura' | 'avulso'
  plano?: string | null
  ciclo?: CicloAssinatura | null
  pacotes?: ItemPacoteCheckout[]
  externalReference?: string
  dueDate?: string
}

export type GerarPixResultado = {
  ok: true
  paymentId: string
  customerId: string
  subscriptionId?: string | null
  /** Copia-e-cola Pix (Asaas) ou URL do checkout (InfinitePay). */
  qrCode: string
  /** URL do checkout InfinitePay (quando aplicável). */
  paymentUrl?: string | null
  qrCodeImage?: string | null
  expirationDate?: string | null
  status: string
  invoiceSlug?: string | null
} | {
  ok: false
  error: string
  codigo?: string
}

export type WebhookResultado = {
  ok: boolean
  processado?: boolean
  duplicado?: boolean
  error?: string
}

export interface ProvedorPagamento {
  readonly nome: string
  criarAssinatura(input: CriarAssinaturaInput): Promise<CriarAssinaturaResultado>
  cobrarAvulso(input: CobrarAvulsoInput): Promise<CobrarAvulsoResultado>
  gerarPix(input: GerarPixInput): Promise<GerarPixResultado>
  consultarPagamento(paymentId: string): Promise<{
    paid: boolean
    status: string
    raw?: unknown
  }>
  processarWebhook(req: Request, body: unknown): Promise<WebhookResultado>
}

export function checkoutProvedorAtual(): ProvedorCheckout {
  const v = String(process.env.CHECKOUT_PROVEDOR || 'asaas').toLowerCase()
  return v === 'stripe' ? 'stripe' : 'asaas'
}

export function pixProvedorAtual(): ProvedorPix {
  // Produto: Pix = InfinitePay; Asaas só se forçado por env.
  const v = String(
    process.env.PAGAMENTO_PIX_PROVEDOR || 'infinitepay',
  ).toLowerCase()
  return v === 'asaas' ? 'asaas' : 'infinitepay'
}
