/**
 * Opt-in / opt-out WhatsApp (LGPD) — histórico + snapshot em clients.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Json } from '@/lib/supabase/database.types'
import { telefoneParaE164 } from '@/lib/whatsapp/telefone'
import type {
  WhatsAppConsentOrigem,
  WhatsAppConsentStatus,
} from '@/lib/whatsapp/tipos'

type AdminClient = SupabaseClient<Database>

export type ConsentimentoAtual = {
  status: WhatsAppConsentStatus | null
  optedInEm: string | null
  optedOutEm: string | null
  podeEnviar: boolean
}

export function podeEnviarWhatsApp(opts: {
  optInEm: string | null | undefined
  optOutEm: string | null | undefined
}): boolean {
  if (!opts.optInEm) return false
  if (!opts.optOutEm) return true
  return new Date(opts.optInEm).getTime() > new Date(opts.optOutEm).getTime()
}

export async function obterConsentimentoCliente(
  db: AdminClient,
  clientId: string,
): Promise<ConsentimentoAtual> {
  const { data } = await db
    .from('clients')
    .select('whatsapp_opt_in_em, whatsapp_opt_out_em')
    .eq('id', clientId)
    .maybeSingle()

  const optedInEm = data?.whatsapp_opt_in_em ?? null
  const optedOutEm = data?.whatsapp_opt_out_em ?? null
  const ok = podeEnviarWhatsApp({ optInEm: optedInEm, optOutEm: optedOutEm })

  return {
    status: ok ? 'opted_in' : optedOutEm ? 'opted_out' : null,
    optedInEm,
    optedOutEm,
    podeEnviar: ok,
  }
}

export async function registrarConsentimento(
  db: AdminClient,
  opts: {
    clientId: string
    officeId: string | null
    telefone: string
    status: WhatsAppConsentStatus
    origem: WhatsAppConsentOrigem
    ip?: string | null
    userAgent?: string | null
    meta?: Record<string, unknown>
  },
): Promise<{ ok: true } | { ok: false; erro: string }> {
  const e164 = telefoneParaE164(opts.telefone)
  if (!e164) return { ok: false, erro: 'telefone_invalido' }

  const agora = new Date().toISOString()
  const metaJson = (opts.meta || {}) as Json

  const { error: histErr } = await db.from('whatsapp_consentimentos').insert({
    client_id: opts.clientId,
    office_id: opts.officeId,
    telefone_e164: e164,
    status: opts.status,
    origem: opts.origem,
    registrado_em: agora,
    ip: opts.ip?.slice(0, 64) || null,
    user_agent: opts.userAgent?.slice(0, 512) || null,
    meta: metaJson,
  })

  if (histErr) {
    return { ok: false, erro: histErr.message }
  }

  const patch =
    opts.status === 'opted_in'
      ? { whatsapp_opt_in_em: agora, whatsapp_opt_out_em: null as string | null }
      : { whatsapp_opt_out_em: agora }

  const { error: clientErr } = await db
    .from('clients')
    .update(patch)
    .eq('id', opts.clientId)

  if (clientErr) {
    return { ok: false, erro: clientErr.message }
  }

  return { ok: true }
}
