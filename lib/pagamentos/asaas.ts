/**
 * Adaptador Asaas: assinatura recorrente (cartão), Pix e cobrança avulsa.
 * Nunca logar número de cartão ou CVV.
 */

import type {
  CobrarAvulsoInput,
  CobrarAvulsoResultado,
  CriarAssinaturaInput,
  CriarAssinaturaResultado,
  DadosCartao,
  DadosCliente,
  GerarPixInput,
  GerarPixResultado,
  ProvedorPagamento,
  WebhookResultado,
} from '@/lib/pagamentos/types'

type AsaasEnv = 'sandbox' | 'producao'

function asaasEnv(): AsaasEnv {
  const v = String(process.env.ASAAS_ENV || 'sandbox').toLowerCase()
  return v === 'producao' || v === 'production' ? 'producao' : 'sandbox'
}

function asaasBaseUrl(): string {
  return asaasEnv() === 'producao'
    ? 'https://api.asaas.com/v3'
    : 'https://api-sandbox.asaas.com/v3'
}

function asaasApiKey(): string {
  const key = process.env.ASAAS_API_KEY?.trim()
  if (!key) throw new Error('ASAAS_API_KEY ausente')
  return key
}

async function asaasFetch<T = unknown>(
  path: string,
  init?: RequestInit & { timeoutMs?: number },
): Promise<{ ok: boolean; status: number; data: T }> {
  const timeoutMs = init?.timeoutMs ?? 60_000
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(`${asaasBaseUrl()}${path}`, {
      ...init,
      signal: ctrl.signal,
      headers: {
        'Content-Type': 'application/json',
        access_token: asaasApiKey(),
        ...(init?.headers || {}),
      },
    })
    const data = (await res.json().catch(() => ({}))) as T
    return { ok: res.ok, status: res.status, data }
  } finally {
    clearTimeout(t)
  }
}

function soDigitos(v: string): string {
  return String(v || '').replace(/\D/g, '')
}

function hojeIsoDate(): string {
  return new Date().toISOString().slice(0, 10)
}

function cicloAsaas(ciclo: 'mensal' | 'anual'): 'MONTHLY' | 'YEARLY' {
  return ciclo === 'anual' ? 'YEARLY' : 'MONTHLY'
}

function erroAsaas(data: unknown, fallback: string): string {
  const d = data as {
    errors?: { description?: string }[]
    message?: string
  }
  const first = d?.errors?.[0]?.description
  return first || d?.message || fallback
}

/** Remove dados sensíveis de cartão de qualquer objeto antes de log/persist. */
export function sanitizarParaLog(obj: unknown): unknown {
  if (!obj || typeof obj !== 'object') return obj
  const clone = JSON.parse(JSON.stringify(obj)) as Record<string, unknown>
  const scrub = (o: Record<string, unknown>) => {
    for (const k of Object.keys(o)) {
      const low = k.toLowerCase()
      if (
        low.includes('ccv') ||
        low.includes('cvv') ||
        low === 'number' ||
        low === 'creditcard' ||
        low === 'credit_card'
      ) {
        o[k] = '[redacted]'
      } else if (o[k] && typeof o[k] === 'object') {
        scrub(o[k] as Record<string, unknown>)
      }
    }
  }
  scrub(clone)
  return clone
}

async function garantirCliente(
  cliente: DadosCliente,
  externalRef?: string,
): Promise<{ ok: true; customerId: string } | { ok: false; error: string }> {
  const cpfCnpj = soDigitos(cliente.cpfCnpj)
  if (cpfCnpj.length < 11) {
    return { ok: false, error: 'CPF/CNPJ inválido' }
  }

  const { ok: okList, data: list } = await asaasFetch<{
    data?: { id: string }[]
  }>(`/customers?cpfCnpj=${cpfCnpj}&limit=1`)

  if (okList && list?.data?.[0]?.id) {
    return { ok: true, customerId: list.data[0].id }
  }

  const { ok, data } = await asaasFetch<{ id?: string }>('/customers', {
    method: 'POST',
    body: JSON.stringify({
      name: cliente.nome,
      email: cliente.email,
      cpfCnpj,
      mobilePhone: soDigitos(cliente.celular),
      phone: soDigitos(cliente.celular),
      postalCode: cliente.postalCode ? soDigitos(cliente.postalCode) : undefined,
      addressNumber: cliente.addressNumber || undefined,
      externalReference: externalRef || undefined,
      notificationDisabled: false,
    }),
  })

  if (!ok || !data?.id) {
    return { ok: false, error: erroAsaas(data, 'Falha ao criar cliente no Asaas') }
  }
  return { ok: true, customerId: data.id }
}

function payloadCartao(cartao: DadosCartao, cliente: DadosCliente) {
  return {
    creditCard: {
      holderName: cartao.holderName,
      number: soDigitos(cartao.number),
      expiryMonth: String(cartao.expiryMonth).padStart(2, '0'),
      expiryYear: String(cartao.expiryYear).length === 2
        ? `20${cartao.expiryYear}`
        : String(cartao.expiryYear),
      ccv: soDigitos(cartao.ccv),
    },
    creditCardHolderInfo: {
      name: cliente.nome,
      email: cliente.email,
      cpfCnpj: soDigitos(cliente.cpfCnpj),
      postalCode: soDigitos(cliente.postalCode || '01310100'),
      addressNumber: cliente.addressNumber || '100',
      phone: soDigitos(cliente.celular),
      mobilePhone: soDigitos(cliente.celular),
    },
  }
}

async function obterQrCodePix(paymentId: string): Promise<{
  qrCode: string
  qrCodeImage?: string | null
  expirationDate?: string | null
}> {
  const { ok, data } = await asaasFetch<{
    payload?: string
    encodedImage?: string
    expirationDate?: string
  }>(`/payments/${paymentId}/pixQrCode`)

  if (!ok) {
    return { qrCode: '' }
  }
  return {
    qrCode: data.payload || '',
    qrCodeImage: data.encodedImage || null,
    expirationDate: data.expirationDate || null,
  }
}

export const asaasProvedor: ProvedorPagamento = {
  nome: 'asaas',

  async criarAssinatura(input: CriarAssinaturaInput): Promise<CriarAssinaturaResultado> {
    try {
      const cliente = await garantirCliente(input.cliente, input.lawyerId)
      if (!cliente.ok) return { ok: false, error: cliente.error }

      const body: Record<string, unknown> = {
        customer: cliente.customerId,
        billingType: 'CREDIT_CARD',
        value: Number(input.valorBrl.toFixed(2)),
        nextDueDate: hojeIsoDate(),
        cycle: cicloAsaas(input.ciclo),
        description: `Marple — Plano ${input.plano} (${input.ciclo})`,
        externalReference: input.externalReference || `sub:${input.lawyerId}:${input.plano}`,
        remoteIp: input.remoteIp,
      }

      if (input.creditCardToken) {
        body.creditCardToken = input.creditCardToken
      } else if (input.cartao) {
        Object.assign(body, payloadCartao(input.cartao, input.cliente))
      } else {
        return { ok: false, error: 'Cartão ou token obrigatório', codigo: 'cartao_ausente' }
      }

      // Anual parcelado: Asaas aceita installmentCount em /payments (não em subscription).
      // Cobra o anual à vista parcelada e o período local fica YEARLY (sem recorrência Asaas).
      if (input.ciclo === 'anual' && input.parcelas && input.parcelas > 1) {
        const payBody: Record<string, unknown> = {
          customer: cliente.customerId,
          billingType: 'CREDIT_CARD',
          dueDate: hojeIsoDate(),
          description: `Marple — Plano ${input.plano} (anual · ${input.parcelas}x)`,
          externalReference:
            input.externalReference || `sub:${input.lawyerId}:${input.plano}`,
          remoteIp: input.remoteIp,
          installmentCount: Math.min(12, Math.max(2, Math.round(input.parcelas))),
          totalValue: Number(input.valorBrl.toFixed(2)),
        }
        if (input.creditCardToken) {
          payBody.creditCardToken = input.creditCardToken
        } else if (input.cartao) {
          Object.assign(payBody, payloadCartao(input.cartao, input.cliente))
        }

        const { ok: okPay, data: pay } = await asaasFetch<{
          id?: string
          status?: string
          creditCardToken?: string
          installment?: string
        }>('/payments', {
          method: 'POST',
          body: JSON.stringify(payBody),
          timeoutMs: 90_000,
        })

        if (!okPay || !pay?.id) {
          return {
            ok: false,
            error: erroAsaas(pay, 'Falha no parcelamento anual'),
            codigo: 'asaas_installment',
          }
        }

        return {
          ok: true,
          // Sem subscription Asaas: renovação anual manual/Pix (ver renovacao.ts)
          subscriptionId: `anual-parc:${pay.id}`,
          customerId: cliente.customerId,
          paymentId: pay.id,
          creditCardToken: pay.creditCardToken || null,
          status: pay.status || 'PENDING',
        }
      }

      const { ok, data } = await asaasFetch<{
        id?: string
        status?: string
        creditCardToken?: string
        payment?: { id?: string }
      }>('/subscriptions', {
        method: 'POST',
        body: JSON.stringify(body),
        timeoutMs: 90_000,
      })

      if (!ok || !data?.id) {
        return {
          ok: false,
          error: erroAsaas(data, 'Falha ao criar assinatura'),
          codigo: 'asaas_subscription',
        }
      }

      return {
        ok: true,
        subscriptionId: data.id,
        customerId: cliente.customerId,
        paymentId: data.payment?.id || null,
        creditCardToken: data.creditCardToken || null,
        status: data.status || 'ACTIVE',
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'erro_assinatura'
      return { ok: false, error: msg }
    }
  },

  async cobrarAvulso(input: CobrarAvulsoInput): Promise<CobrarAvulsoResultado> {
    try {
      const cliente = await garantirCliente(input.cliente, input.lawyerId)
      if (!cliente.ok) return { ok: false, error: cliente.error }

      const body: Record<string, unknown> = {
        customer: cliente.customerId,
        billingType: 'CREDIT_CARD',
        value: Number(input.valorBrl.toFixed(2)),
        dueDate: hojeIsoDate(),
        description: input.descricao,
        externalReference: input.externalReference || `avulso:${input.lawyerId}`,
        remoteIp: input.remoteIp,
      }

      if (input.creditCardToken) {
        body.creditCardToken = input.creditCardToken
      } else if (input.cartao) {
        Object.assign(body, payloadCartao(input.cartao, input.cliente))
      } else {
        return { ok: false, error: 'Cartão ou token obrigatório', codigo: 'cartao_ausente' }
      }

      const { ok, data } = await asaasFetch<{
        id?: string
        status?: string
        creditCardToken?: string
      }>('/payments', {
        method: 'POST',
        body: JSON.stringify(body),
        timeoutMs: 90_000,
      })

      if (!ok || !data?.id) {
        return {
          ok: false,
          error: erroAsaas(data, 'Falha na cobrança'),
          codigo: 'asaas_payment',
        }
      }

      return {
        ok: true,
        paymentId: data.id,
        customerId: cliente.customerId,
        status: data.status || 'PENDING',
        creditCardToken: data.creditCardToken || null,
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'erro_cobranca'
      return { ok: false, error: msg }
    }
  },

  async gerarPix(input: GerarPixInput): Promise<GerarPixResultado> {
    try {
      const cliente = await garantirCliente(input.cliente, input.lawyerId)
      if (!cliente.ok) return { ok: false, error: cliente.error }

      let subscriptionId: string | null = null
      let paymentId: string | null = null
      let status = 'PENDING'

      if (input.modo === 'assinatura' && input.plano && input.ciclo) {
        const { ok, data } = await asaasFetch<{
          id?: string
          status?: string
        }>('/subscriptions', {
          method: 'POST',
          body: JSON.stringify({
            customer: cliente.customerId,
            billingType: 'PIX',
            value: Number(input.valorBrl.toFixed(2)),
            nextDueDate: input.dueDate || hojeIsoDate(),
            cycle: cicloAsaas(input.ciclo),
            description: input.descricao,
            externalReference:
              input.externalReference ||
              `subpix:${input.lawyerId}:${input.plano}`,
          }),
        })

        if (!ok || !data?.id) {
          return {
            ok: false,
            error: erroAsaas(data, 'Falha ao criar assinatura Pix'),
            codigo: 'asaas_sub_pix',
          }
        }
        subscriptionId = data.id
        status = data.status || 'ACTIVE'

        // Busca a primeira cobrança da assinatura
        const pays = await asaasFetch<{ data?: { id: string; status: string }[] }>(
          `/subscriptions/${subscriptionId}/payments?limit=1`,
        )
        paymentId = pays.data?.data?.[0]?.id || null
      } else {
        const { ok, data } = await asaasFetch<{
          id?: string
          status?: string
        }>('/payments', {
          method: 'POST',
          body: JSON.stringify({
            customer: cliente.customerId,
            billingType: 'PIX',
            value: Number(input.valorBrl.toFixed(2)),
            dueDate: input.dueDate || hojeIsoDate(),
            description: input.descricao,
            externalReference:
              input.externalReference || `pix:${input.lawyerId}`,
          }),
        })

        if (!ok || !data?.id) {
          return {
            ok: false,
            error: erroAsaas(data, 'Falha ao gerar Pix'),
            codigo: 'asaas_pix',
          }
        }
        paymentId = data.id
        status = data.status || 'PENDING'
      }

      if (!paymentId) {
        return {
          ok: false,
          error: 'Cobrança Pix criada, mas ID não retornado',
          codigo: 'pix_sem_id',
        }
      }

      const qr = await obterQrCodePix(paymentId)
      if (!qr.qrCode) {
        return {
          ok: false,
          error: 'Não foi possível obter o QR Code Pix',
          codigo: 'pix_qr',
        }
      }

      return {
        ok: true,
        paymentId,
        customerId: cliente.customerId,
        subscriptionId,
        qrCode: qr.qrCode,
        qrCodeImage: qr.qrCodeImage,
        expirationDate: qr.expirationDate,
        status,
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'erro_pix'
      return { ok: false, error: msg }
    }
  },

  async consultarPagamento(paymentId: string) {
    const { ok, data } = await asaasFetch<{ status?: string }>(
      `/payments/${paymentId}`,
    )
    const status = data?.status || 'UNKNOWN'
    const paid =
      ok &&
      (status === 'RECEIVED' ||
        status === 'CONFIRMED' ||
        status === 'RECEIVED_IN_CASH')
    return { paid, status, raw: sanitizarParaLog(data) }
  },

  async processarWebhook(req: Request, body: unknown): Promise<WebhookResultado> {
    const tokenEsperado = process.env.ASAAS_WEBHOOK_TOKEN?.trim()
    if (tokenEsperado) {
      const recebido =
        req.headers.get('asaas-access-token') ||
        req.headers.get('Asaas-Access-Token') ||
        ''
      if (recebido !== tokenEsperado) {
        return { ok: false, error: 'token_invalido' }
      }
    }

    const evt = body as {
      event?: string
      payment?: { id?: string; status?: string; externalReference?: string }
      id?: string
    }

    if (!evt?.event) {
      return { ok: true, processado: false }
    }

    // Ativação real fica em lib/pagamentos/ativacao.ts (chamado pelo route handler)
    return { ok: true, processado: true }
  },
}

export function asaasConfigurado(): boolean {
  return Boolean(process.env.ASAAS_API_KEY?.trim())
}
