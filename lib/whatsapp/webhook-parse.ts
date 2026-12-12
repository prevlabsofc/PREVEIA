/**
 * Parse do payload de webhook Meta (messages + statuses).
 */

import type {
  WebhookInboundMessage,
  WebhookStatusEvent,
  WhatsAppCategoriaConversa,
} from '@/lib/whatsapp/tipos'

function asRecord(v: unknown): Record<string, unknown> | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  return v as Record<string, unknown>
}

function str(v: unknown): string | null {
  if (typeof v === 'string' && v.trim()) return v.trim()
  if (typeof v === 'number' && Number.isFinite(v)) return String(v)
  return null
}

function categoriaDe(raw: string | null): WhatsAppCategoriaConversa | null {
  if (!raw) return null
  const c = raw.toLowerCase()
  if (
    c === 'utility' ||
    c === 'marketing' ||
    c === 'authentication' ||
    c === 'service'
  ) {
    return c
  }
  return null
}

export type WebhookParseResult = {
  statuses: WebhookStatusEvent[]
  inbound: WebhookInboundMessage[]
}

export function parseWebhookPayload(body: unknown): WebhookParseResult {
  const statuses: WebhookStatusEvent[] = []
  const inbound: WebhookInboundMessage[] = []

  const root = asRecord(body)
  if (!root) return { statuses, inbound }

  const entries = Array.isArray(root.entry) ? root.entry : []
  for (const entry of entries) {
    const e = asRecord(entry)
    if (!e) continue
    const changes = Array.isArray(e.changes) ? e.changes : []
    for (const change of changes) {
      const ch = asRecord(change)
      if (!ch) continue
      const value = asRecord(ch.value)
      if (!value) continue

      const statusArr = Array.isArray(value.statuses) ? value.statuses : []
      for (const st of statusArr) {
        const s = asRecord(st)
        if (!s) continue
        const wamid = str(s.id)
        const statusRaw = str(s.status)?.toLowerCase()
        if (!wamid || !statusRaw) continue
        if (
          statusRaw !== 'sent' &&
          statusRaw !== 'delivered' &&
          statusRaw !== 'read' &&
          statusRaw !== 'failed'
        ) {
          continue
        }

        const conv = asRecord(s.conversation)
        const pricing = asRecord(s.pricing)
        const errors = Array.isArray(s.errors) ? s.errors : []
        const firstErr = errors.length ? asRecord(errors[0]) : null

        statuses.push({
          wamid,
          status: statusRaw,
          timestamp: str(s.timestamp) || String(Math.floor(Date.now() / 1000)),
          recipientId: str(s.recipient_id),
          conversationId: str(conv?.id),
          conversationCategory: categoriaDe(
            str(asRecord(conv?.origin)?.type) || str(pricing?.category),
          ),
          pricingBillable:
            typeof pricing?.billable === 'boolean' ? pricing.billable : null,
          errorCode: str(firstErr?.code),
          errorMessage: str(firstErr?.message) || str(firstErr?.title),
        })
      }

      const msgArr = Array.isArray(value.messages) ? value.messages : []
      for (const msg of msgArr) {
        const m = asRecord(msg)
        if (!m) continue
        const wamid = str(m.id)
        const from = str(m.from)
        if (!wamid || !from) continue
        const type = str(m.type) || 'unknown'
        let text: string | null = null
        if (type === 'text') {
          text = str(asRecord(m.text)?.body)
        } else if (type === 'button') {
          text = str(asRecord(m.button)?.text) || str(asRecord(m.button)?.payload)
        } else if (type === 'interactive') {
          const interactive = asRecord(m.interactive)
          const buttonReply = asRecord(interactive?.button_reply)
          const listReply = asRecord(interactive?.list_reply)
          text =
            str(buttonReply?.title) ||
            str(buttonReply?.id) ||
            str(listReply?.title) ||
            str(listReply?.id)
        }

        inbound.push({
          wamid,
          from,
          timestamp: str(m.timestamp) || String(Math.floor(Date.now() / 1000)),
          type,
          text,
          raw: m,
        })
      }
    }
  }

  return { statuses, inbound }
}

/** Detecta pedido de opt-out (parar / stop / sair). */
export function textoEhOptOut(texto: string | null | undefined): boolean {
  if (!texto) return false
  const t = texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
  return (
    t === 'parar' ||
    t === 'stop' ||
    t === 'sair' ||
    t === 'cancelar' ||
    t === 'unsubscribe' ||
    t === 'optout' ||
    t === 'opt-out' ||
    t.startsWith('parar de receber')
  )
}
