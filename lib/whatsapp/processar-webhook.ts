/**
 * Processa eventos do webhook Meta: status + inbound → notificação interna.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Json } from '@/lib/supabase/database.types'
import { criarNotificacoes, NOTIF_TIPO } from '@/lib/notifications'
import {
  registrarConsentimento,
} from '@/lib/whatsapp/consentimento'
import { obterOuCriarConversa } from '@/lib/whatsapp/custos'
import {
  parseWebhookPayload,
  textoEhOptOut,
} from '@/lib/whatsapp/webhook-parse'
import type { WhatsAppMsgStatus } from '@/lib/whatsapp/tipos'
import {
  escapePostgrestOrIlike,
  montarOr,
} from '@/lib/seguranca/postgrest-escape'

type AdminClient = SupabaseClient<Database>

function statusParaDb(
  s: 'sent' | 'delivered' | 'read' | 'failed',
): WhatsAppMsgStatus {
  return s
}

async function resolverClientePorTelefone(
  db: AdminClient,
  telefone: string,
): Promise<{ clientId: string; officeId: string | null; nome: string | null } | null> {
  const digits = telefone.replace(/\D/g, '')
  const variantes = [digits]
  if (digits.startsWith('55') && digits.length > 11) {
    variantes.push(digits.slice(2))
  } else if (!digits.startsWith('55')) {
    variantes.push(`55${digits}`)
  }

  for (const v of variantes) {
    const { data } = await db
      .from('clients')
      .select('id, office_id, name, whatsapp, phone')
      .or(
        (() => {
          const dig = v.slice(-11).replace(/[^0-9]/g, '')
          return montarOr(
            escapePostgrestOrIlike('whatsapp', `%${dig}%`),
            escapePostgrestOrIlike('phone', `%${dig}%`),
          )
        })(),
      )
      .limit(5)

    if (data && data.length === 1) {
      return {
        clientId: data[0].id,
        officeId: data[0].office_id,
        nome: data[0].name,
      }
    }

    if (data && data.length > 1) {
      // Preferência: match mais recente com office
      const comOffice = data.find((c) => c.office_id)
      const pick = comOffice || data[0]
      return {
        clientId: pick.id,
        officeId: pick.office_id,
        nome: pick.name,
      }
    }
  }

  // Fallback: última mensagem outbound para este telefone
  const { data: last } = await db
    .from('whatsapp_mensagens')
    .select('client_id, office_id')
    .eq('telefone_e164', digits.startsWith('55') ? digits : `55${digits}`)
    .eq('direcao', 'outbound')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (last?.client_id) {
    return {
      clientId: last.client_id,
      officeId: last.office_id,
      nome: null,
    }
  }

  return null
}

async function destinatariosEscritorio(
  db: AdminClient,
  officeId: string,
  clientId: string | null,
): Promise<string[]> {
  const ids = new Set<string>()

  const { data: office } = await db
    .from('offices')
    .select('owner_id')
    .eq('id', officeId)
    .maybeSingle()
  if (office?.owner_id) ids.add(office.owner_id)

  if (clientId) {
    const { data: client } = await db
      .from('clients')
      .select('lawyer_id, assigned_lawyer_id')
      .eq('id', clientId)
      .maybeSingle()
    if (client?.assigned_lawyer_id) ids.add(client.assigned_lawyer_id)
    if (client?.lawyer_id) ids.add(client.lawyer_id)
  }

  if (ids.size === 0) {
    const { data: members } = await db
      .from('office_members')
      .select('lawyer_id')
      .eq('office_id', officeId)
      .limit(5)
    for (const m of members || []) {
      if (m.lawyer_id) ids.add(m.lawyer_id)
    }
  }

  return [...ids]
}

export async function processarWebhookWhatsApp(
  db: AdminClient,
  body: unknown,
): Promise<{ statuses: number; inbound: number; optOuts: number }> {
  const parsed = parseWebhookPayload(body)
  let statusesOk = 0
  let inboundOk = 0
  let optOuts = 0

  for (const st of parsed.statuses) {
    const { data: msg } = await db
      .from('whatsapp_mensagens')
      .select('id, conversa_id, office_id, client_id, telefone_e164')
      .eq('wamid', st.wamid)
      .maybeSingle()

    if (!msg) continue

    await db
      .from('whatsapp_mensagens')
      .update({
        status: statusParaDb(st.status),
        status_em: new Date(Number(st.timestamp) * 1000).toISOString(),
        erro_codigo: st.errorCode,
        erro_mensagem: st.errorMessage?.slice(0, 500) || null,
      })
      .eq('id', msg.id)

    if (st.conversationId && msg.conversa_id) {
      const patch: {
        meta_conversation_id: string
        categoria?: string
        billable?: boolean
      } = { meta_conversation_id: st.conversationId }
      if (st.conversationCategory) patch.categoria = st.conversationCategory
      if (typeof st.pricingBillable === 'boolean') {
        patch.billable = st.pricingBillable
      }
      await db.from('whatsapp_conversas').update(patch).eq('id', msg.conversa_id)
    } else if (st.conversationId && msg.office_id && msg.telefone_e164) {
      try {
        await obterOuCriarConversa(db, {
          officeId: msg.office_id,
          clientId: msg.client_id,
          telefoneE164: msg.telefone_e164,
          categoria: st.conversationCategory || 'utility',
          metaConversationId: st.conversationId,
          billable: st.pricingBillable ?? true,
        })
      } catch {
        /* soft-fail */
      }
    }

    statusesOk++
  }

  for (const msg of parsed.inbound) {
    const cliente = await resolverClientePorTelefone(db, msg.from)
    const officeId = cliente?.officeId
    if (!officeId) {
      // Sem escritório conhecido — ainda registra se possível via última msg
      continue
    }

    const e164 = msg.from.replace(/\D/g, '').startsWith('55')
      ? msg.from.replace(/\D/g, '')
      : `55${msg.from.replace(/\D/g, '')}`

    let conversaId: string | null = null
    try {
      const conv = await obterOuCriarConversa(db, {
        officeId,
        clientId: cliente?.clientId || null,
        telefoneE164: e164,
        categoria: 'service',
        billable: false,
      })
      conversaId = conv.conversaId
    } catch {
      /* soft-fail */
    }

    await db.from('whatsapp_mensagens').insert({
      office_id: officeId,
      client_id: cliente?.clientId || null,
      conversa_id: conversaId,
      wamid: msg.wamid,
      direcao: 'inbound',
      corpo: msg.text,
      status: 'received',
      status_em: new Date(Number(msg.timestamp) * 1000).toISOString(),
      telefone_e164: e164,
      meta: { type: msg.type, raw: msg.raw } as Json,
    })

    if (textoEhOptOut(msg.text) && cliente?.clientId) {
      await registrarConsentimento(db, {
        clientId: cliente.clientId,
        officeId,
        telefone: e164,
        status: 'opted_out',
        origem: 'opt_out_reply',
        meta: { wamid: msg.wamid },
      })
      optOuts++
    }

    const dest = await destinatariosEscritorio(
      db,
      officeId,
      cliente?.clientId || null,
    )
    if (dest.length) {
      const preview = (msg.text || `[${msg.type}]`).slice(0, 180)
      const nome = cliente?.nome || 'Cliente'
      await criarNotificacoes(db, {
        userIds: dest,
        titulo: `WhatsApp de ${nome}`,
        corpo: preview,
        tipo: NOTIF_TIPO.whatsappInbound,
        categoria: 'mensagens',
        officeId,
        link: cliente?.clientId ? `/clientes/${cliente.clientId}` : '/clientes',
        meta: { wamid: msg.wamid, telefone: e164 },
      })
    }

    inboundOk++
  }

  return { statuses: statusesOk, inbound: inboundOk, optOuts }
}
