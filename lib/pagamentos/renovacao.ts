/**
 * Renovação / grace / bloqueio de assinaturas Pix (InfinitePay).
 * Cartão recorrente fica a cargo do Asaas + webhook.
 */

import { Resend } from 'resend'
import { tryCreateAdminClient } from '@/lib/supabase/admin'
import { NOTIF_TIPO } from '@/lib/notifications'
import { resendFromEmail, RESEND_REPLY_TO } from '@/lib/resend-from'
import {
  PIX_DIAS_ANTES_VENCIMENTO,
  PIX_DIAS_GRACE,
  PIX_DIAS_LEMBRETE_APOS_VENCIMENTO,
  appBaseUrl,
} from '@/lib/pagamentos/constantes'
import { asaasProvedor } from '@/lib/pagamentos/asaas'
import { infinitePayProvedor } from '@/lib/pagamentos/infinitepay'
import { pixProvedorAtual } from '@/lib/pagamentos/types'
import { precoPixCheio } from '@/lib/pagamentos/precos'
import {
  lerMetadata,
  periodoPagoAte,
  type AssinaturaMetadata,
  type AssinaturaRowExt,
} from '@/lib/pagamentos/assinatura-tipos'
import { precoDoCiclo, normalizarPlano } from '@/lib/planos/limites'
import type { CicloAssinatura } from '@/lib/pagamentos/types'

function addDays(d: Date, days: number): Date {
  const x = new Date(d.getTime())
  x.setUTCDate(x.getUTCDate() + days)
  return x
}

function startOfUtcDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
}

function diasEntre(a: Date, b: Date): number {
  const ms = startOfUtcDay(b).getTime() - startOfUtcDay(a).getTime()
  return Math.round(ms / 86_400_000)
}

/** current_period_end de acesso = período pago + grace (compatível com assinaturaPeriodoValido). */
export function currentPeriodEndComGrace(periodoPagoAteIso: string): string {
  const pago = new Date(periodoPagoAteIso)
  return addDays(pago, PIX_DIAS_GRACE).toISOString()
}

export function calcularProximoPeriodoPago(
  ciclo: CicloAssinatura | string,
  aPartirDe = new Date(),
): string {
  const d = new Date(aPartirDe.getTime())
  if (String(ciclo) === 'anual') {
    d.setUTCFullYear(d.getUTCFullYear() + 1)
  } else {
    d.setUTCMonth(d.getUTCMonth() + 1)
  }
  return d.toISOString()
}

export async function renovarAssinaturaAposPagamento(opts: {
  lawyerId: string
  ciclo: CicloAssinatura | string
  plano: string
  valorCentavos: number
  provedor: string
  metodo: 'pix' | 'credit_card'
  customerId?: string | null
  subscriptionId?: string | null
  paymentId?: string | null
}): Promise<{ ok: boolean; error?: string }> {
  const admin = tryCreateAdminClient()
  if (!admin) return { ok: false, error: 'config_ausente' }

  const periodoPago = calcularProximoPeriodoPago(opts.ciclo)
  const acessoAte = currentPeriodEndComGrace(periodoPago)
  const agora = new Date().toISOString()

  const meta: AssinaturaMetadata = {
    periodo_pago_ate: periodoPago,
    metodo_pagamento: opts.metodo,
    pix_checkout_url: null,
    pix_order_nsu: null,
    lembrete_d5_em: null,
    lembrete_0_em: null,
    lembrete_d3_em: null,
    acesso_bloqueado_em: null,
    ultimo_payment_id: opts.paymentId || null,
  }

  const row = {
    lawyer_id: opts.lawyerId,
    plano: opts.plano,
    ciclo: opts.ciclo,
    status: 'ativa',
    provedor: opts.provedor,
    provedor_customer_id: opts.customerId || null,
    provedor_subscription_id: opts.subscriptionId || null,
    valor_centavos: opts.valorCentavos,
    current_period_end: acessoAte,
    metodo_pagamento: opts.metodo,
    pix_checkout_url: null,
    pix_order_nsu: null,
    acesso_bloqueado_em: null,
    metadata: meta,
    updated_at: agora,
  }

  const { error } = await admin
    .from('assinaturas')
    .upsert(row as never, { onConflict: 'lawyer_id' })

  if (error) return { ok: false, error: error.message }
  return { ok: true }
}

async function enviarEmailPix(opts: {
  email: string
  nome: string
  assunto: string
  html: string
}): Promise<boolean> {
  const key = process.env.RESEND_API_KEY?.trim()
  if (!key) return false
  try {
    const resend = new Resend(key)
    const { error } = await resend.emails.send({
      from: resendFromEmail(),
      to: opts.email,
      replyTo: RESEND_REPLY_TO,
      subject: opts.assunto,
      html: opts.html,
    })
    return !error
  } catch {
    return false
  }
}

async function notificar(
  lawyerId: string,
  title: string,
  type: string,
  link?: string,
) {
  const admin = tryCreateAdminClient()
  if (!admin) return
  await admin.from('notifications').insert({
    lawyer_id: lawyerId,
    title,
    type,
    link: link || '/assinatura',
  } as never)
}

function htmlLembretePix(opts: {
  nome: string
  plano: string
  vencimento: string
  link: string
  tipo: 'd5' | 'd0' | 'd3' | 'bloqueio'
}): string {
  const msgs = {
    d5: 'Sua assinatura vence em breve. Pague via Pix para manter o acesso sem interrupção.',
    d0: 'Sua assinatura vence hoje. Use o link abaixo para pagar via Pix.',
    d3: 'Ainda não identificamos o pagamento. Seu acesso pode ser bloqueado em breve.',
    bloqueio:
      'Seu acesso foi temporariamente bloqueado por falta de pagamento. Seus dados estão seguros — basta pagar para reativar.',
  }
  return `
  <div style="font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;color:#18213A">
    <p>Olá${opts.nome ? `, ${opts.nome}` : ''}!</p>
    <p>${msgs[opts.tipo]}</p>
    <p><strong>Plano:</strong> ${opts.plano}<br/>
    <strong>Vencimento:</strong> ${opts.vencimento}</p>
    <p style="margin:24px 0">
      <a href="${opts.link}" style="background:#D9A21B;color:#18213A;padding:12px 20px;border-radius:4px;text-decoration:none;font-weight:700">
        Pagar com Pix
      </a>
    </p>
    <p style="font-size:12px;color:#5C6478">Marple · pagamento via InfinitePay</p>
  </div>`
}

async function gerarLinkRenovacaoPix(
  sub: AssinaturaRowExt,
  lawyer: { id: string; name: string | null; email: string | null; cpf: string | null; whatsapp: string | null; phone: string | null },
): Promise<{ url: string; orderNsu: string; paymentId: string } | null> {
  const plano = normalizarPlano(sub.plano)
  const ciclo = (String(sub.ciclo) === 'anual' ? 'anual' : 'mensal') as CicloAssinatura
  const valor = precoPixCheio(precoDoCiclo(plano, ciclo))
  const orderNsu = `renpix:${lawyer.id}:${Date.now()}`

  const provedorPix =
    pixProvedorAtual() === 'infinitepay' ? infinitePayProvedor : asaasProvedor
  const result = await provedorPix.gerarPix({
    lawyerId: lawyer.id,
    valorBrl: valor,
    descricao: `Marple — Renovação plano ${plano} (${ciclo})`,
    cliente: {
      nome: String(lawyer.name || 'Cliente Marple'),
      email: String(lawyer.email || ''),
      cpfCnpj: String(lawyer.cpf || '00000000000'),
      celular: String(lawyer.whatsapp || lawyer.phone || '11999999999'),
    },
    modo: 'assinatura',
    plano,
    ciclo,
    externalReference: orderNsu,
  })

  if (!result.ok) return null
  const url = result.paymentUrl || result.qrCode
  if (!url) return null
  return { url, orderNsu, paymentId: result.paymentId }
}

async function atualizarSub(
  id: string,
  patch: Record<string, unknown>,
) {
  const admin = tryCreateAdminClient()
  if (!admin) return
  await admin
    .from('assinaturas')
    .update({ ...patch, updated_at: new Date().toISOString() } as never)
    .eq('id', id)
}

export type CronPixResultado = {
  analisadas: number
  linksGerados: number
  lembretes: number
  bloqueios: number
  erros: string[]
  dry?: boolean
}

/**
 * Cron diário: 5 dias antes → link Pix; no vencimento e +3 dias → lembretes;
 * após PIX_DIAS_GRACE → past_due (acesso bloqueado, dados preservados).
 */
export async function processarCronCobrancaPix(opts?: {
  dry?: boolean
}): Promise<CronPixResultado> {
  const dry = Boolean(opts?.dry)
  const out: CronPixResultado = {
    analisadas: 0,
    linksGerados: 0,
    lembretes: 0,
    bloqueios: 0,
    erros: [],
    dry,
  }

  const admin = tryCreateAdminClient()
  if (!admin) {
    out.erros.push('config_ausente')
    return out
  }

  const { data: rows, error } = await admin
    .from('assinaturas')
    .select('*')
    .in('status', ['ativa', 'past_due'])
    .limit(500)

  if (error) {
    out.erros.push(error.message)
    return out
  }

  const hoje = new Date()
  const subs = (rows || []) as AssinaturaRowExt[]

  for (const sub of subs) {
    out.analisadas++
    if (!sub.lawyer_id || !sub.id) continue

    const meta = lerMetadata(sub.metadata)
    const metodo =
      String(sub.metodo_pagamento || meta.metodo_pagamento || '').toLowerCase()
    const provedor = String(sub.provedor || meta.provedor || '').toLowerCase()

    // Só Pix / InfinitePay (cartão Asaas renova sozinho)
    const ehPix =
      metodo === 'pix' ||
      provedor === 'infinitepay' ||
      Boolean(meta.pix_order_nsu || sub.pix_order_nsu)
    if (!ehPix && metodo === 'credit_card') continue
    if (!ehPix && provedor === 'asaas' && !metodo) continue

    const pagoAte = periodoPagoAte(sub)
    if (!pagoAte) continue

    const delta = diasEntre(hoje, pagoAte) // positivo = ainda não venceu
    const diasAposVenc = -delta

    const { data: lawyer } = await admin
      .from('lawyers')
      .select('id, name, email, cpf, whatsapp, phone')
      .eq('id', sub.lawyer_id)
      .maybeSingle()

    if (!lawyer?.email) {
      out.erros.push(`sem_email:${sub.lawyer_id}`)
      continue
    }

    const vencFmt = pagoAte.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
    const planoNome = String(sub.plano || 'plano')
    const base = appBaseUrl()

    // Bloqueio após grace
    if (diasAposVenc >= PIX_DIAS_GRACE && sub.status !== 'past_due') {
      const linkExistente =
        sub.pix_checkout_url || meta.pix_checkout_url || `${base}/assinatura`
      if (!dry) {
        await atualizarSub(sub.id, {
          status: 'past_due',
          acesso_bloqueado_em: hoje.toISOString(),
          metadata: {
            ...meta,
            acesso_bloqueado_em: hoje.toISOString(),
          },
        })
        await notificar(
          sub.lawyer_id,
          'Acesso bloqueado — pendência de pagamento Pix. Seus dados estão seguros.',
          NOTIF_TIPO.warning,
          linkExistente,
        )
        await enviarEmailPix({
          email: lawyer.email,
          nome: String(lawyer.name || ''),
          assunto: 'Marple — acesso bloqueado (pagamento Pix pendente)',
          html: htmlLembretePix({
            nome: String(lawyer.name || ''),
            plano: planoNome,
            vencimento: vencFmt,
            link: linkExistente,
            tipo: 'bloqueio',
          }),
        })
      }
      out.bloqueios++
      continue
    }

    // 5 dias antes: gerar link
    if (
      delta === PIX_DIAS_ANTES_VENCIMENTO &&
      !meta.lembrete_d5_em &&
      sub.status === 'ativa'
    ) {
      if (!dry) {
        const link = await gerarLinkRenovacaoPix(sub, lawyer)
        if (!link) {
          out.erros.push(`falha_link:${sub.lawyer_id}`)
        } else {
          const novoMeta: AssinaturaMetadata = {
            ...meta,
            lembrete_d5_em: hoje.toISOString(),
            pix_checkout_url: link.url,
            pix_order_nsu: link.orderNsu,
            metodo_pagamento: 'pix',
          }
          await atualizarSub(sub.id, {
            pix_checkout_url: link.url,
            pix_order_nsu: link.orderNsu,
            pix_lembrete_enviado_em: hoje.toISOString(),
            metodo_pagamento: 'pix',
            metadata: novoMeta,
          })
          await admin.from('checkout_pagamentos').upsert(
            {
              lawyer_id: sub.lawyer_id,
              provedor: 'infinitepay',
              provedor_payment_id: link.paymentId,
              tipo: 'assinatura',
              plano: sub.plano,
              ciclo: sub.ciclo,
              metodo: 'pix',
              status: 'pendente',
              valor_centavos: sub.valor_centavos || 0,
              metadata: {
                lawyerId: sub.lawyer_id,
                tipo: 'assinatura',
                plano: sub.plano,
                ciclo: sub.ciclo,
                renovacao: true,
                order_nsu: link.orderNsu,
              },
              updated_at: hoje.toISOString(),
            } as never,
            { onConflict: 'provedor,provedor_payment_id' },
          )
          await notificar(
            sub.lawyer_id,
            `Renovação Pix disponível — vence em ${PIX_DIAS_ANTES_VENCIMENTO} dias.`,
            NOTIF_TIPO.info,
            link.url,
          )
          await enviarEmailPix({
            email: lawyer.email,
            nome: String(lawyer.name || ''),
            assunto: 'Marple — link Pix para renovar sua assinatura',
            html: htmlLembretePix({
              nome: String(lawyer.name || ''),
              plano: planoNome,
              vencimento: vencFmt,
              link: link.url,
              tipo: 'd5',
            }),
          })
          out.linksGerados++
          out.lembretes++
        }
      } else {
        out.linksGerados++
        out.lembretes++
      }
      continue
    }

    const linkPagamento =
      sub.pix_checkout_url ||
      meta.pix_checkout_url ||
      `${base}/checkout/${encodeURIComponent(String(sub.plano || 'essencial'))}`

    // No vencimento
    if (delta === 0 && !meta.lembrete_0_em) {
      if (!dry) {
        await atualizarSub(sub.id, {
          metadata: { ...meta, lembrete_0_em: hoje.toISOString() },
        })
        await notificar(
          sub.lawyer_id,
          'Assinatura vence hoje — pague via Pix para manter o acesso.',
          NOTIF_TIPO.warning,
          linkPagamento,
        )
        await enviarEmailPix({
          email: lawyer.email,
          nome: String(lawyer.name || ''),
          assunto: 'Marple — sua assinatura vence hoje',
          html: htmlLembretePix({
            nome: String(lawyer.name || ''),
            plano: planoNome,
            vencimento: vencFmt,
            link: linkPagamento,
            tipo: 'd0',
          }),
        })
      }
      out.lembretes++
      continue
    }

    // +3 dias
    if (
      diasAposVenc === PIX_DIAS_LEMBRETE_APOS_VENCIMENTO &&
      !meta.lembrete_d3_em
    ) {
      if (!dry) {
        await atualizarSub(sub.id, {
          metadata: { ...meta, lembrete_d3_em: hoje.toISOString() },
        })
        await notificar(
          sub.lawyer_id,
          'Lembrete: pagamento Pix ainda pendente.',
          NOTIF_TIPO.warning,
          linkPagamento,
        )
        await enviarEmailPix({
          email: lawyer.email,
          nome: String(lawyer.name || ''),
          assunto: 'Marple — lembrete de pagamento Pix',
          html: htmlLembretePix({
            nome: String(lawyer.name || ''),
            plano: planoNome,
            vencimento: vencFmt,
            link: linkPagamento,
            tipo: 'd3',
          }),
        })
      }
      out.lembretes++
    }
  }

  return out
}
