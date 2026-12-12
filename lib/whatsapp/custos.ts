/**
 * Limite mensal e custo estimado por conversa WhatsApp (Meta CBP).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import {
  limitesDoPlano,
  normalizarPlano,
  type PlanoLimiteId,
} from '@/lib/planos/limites'
import type { WhatsAppCategoriaConversa } from '@/lib/whatsapp/tipos'

type AdminClient = SupabaseClient<Database>

/** Estimativas USD (Brasil, ordem de grandeza — ajustar conforme fatura Meta). */
export const CUSTO_USD_POR_CATEGORIA: Record<WhatsAppCategoriaConversa, number> = {
  utility: 0.035,
  marketing: 0.0625,
  authentication: 0.0315,
  service: 0,
}

const USD_PARA_BRL = Number(process.env.WHATSAPP_USD_BRL || '5.5') || 5.5

export function mesRefAgora(d = new Date()): string {
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  return `${y}-${m}`
}

export function estimarCusto(
  categoria: WhatsAppCategoriaConversa,
  billable = true,
): { usd: number; brl: number } {
  if (!billable) return { usd: 0, brl: 0 }
  const usd = CUSTO_USD_POR_CATEGORIA[categoria] ?? CUSTO_USD_POR_CATEGORIA.utility
  return { usd, brl: Math.round(usd * USD_PARA_BRL * 10000) / 10000 }
}

export async function limiteWhatsAppEscritorio(
  db: AdminClient,
  officeId: string,
): Promise<{ limite: number; plano: PlanoLimiteId }> {
  const { data: office } = await db
    .from('offices')
    .select('whatsapp_limite_mensal, owner_id')
    .eq('id', officeId)
    .maybeSingle()

  if (
    office?.whatsapp_limite_mensal != null &&
    Number.isFinite(office.whatsapp_limite_mensal)
  ) {
    return {
      limite: Math.max(0, Number(office.whatsapp_limite_mensal)),
      plano: 'starter',
    }
  }

  let plano: PlanoLimiteId = 'trial'
  const ownerId = office?.owner_id
  if (ownerId) {
    const { data: ass } = await db
      .from('assinaturas')
      .select('plano, status')
      .eq('lawyer_id', ownerId)
      .in('status', ['ativa', 'trialing', 'past_due'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (ass?.plano) {
      plano = normalizarPlano(String(ass.plano))
    } else {
      const { data: lawyer } = await db
        .from('lawyers')
        .select('plan')
        .eq('id', ownerId)
        .maybeSingle()
      if (lawyer?.plan) {
        plano = normalizarPlano(String(lawyer.plan))
      }
    }
  }

  const L = limitesDoPlano(plano)
  return { limite: L.whatsappConversasMes, plano }
}

export type ChecagemLimite = {
  ok: boolean
  atual: number
  limite: number
  mesRef: string
  pertoDoLimite: boolean
}

export async function checarLimiteMensal(
  db: AdminClient,
  officeId: string,
): Promise<ChecagemLimite> {
  const mes = mesRefAgora()
  const { limite } = await limiteWhatsAppEscritorio(db, officeId)

  const { data: uso } = await db
    .from('whatsapp_uso_mensal')
    .select('conversas_count')
    .eq('office_id', officeId)
    .eq('mes_ref', mes)
    .maybeSingle()

  const atual = Number(uso?.conversas_count || 0)
  const pertoDoLimite = limite > 0 && atual / limite >= 0.8
  return {
    ok: limite <= 0 ? false : atual < limite,
    atual,
    limite,
    mesRef: mes,
    pertoDoLimite,
  }
}

/**
 * Registra (ou reutiliza) conversa aberta nas últimas 24h para o mesmo telefone.
 * Meta cobra por janela de conversa; reutilizamos se ainda válida.
 */
export async function obterOuCriarConversa(
  db: AdminClient,
  opts: {
    officeId: string
    clientId: string | null
    telefoneE164: string
    categoria: WhatsAppCategoriaConversa
    metaConversationId?: string | null
    billable?: boolean
  },
): Promise<{ conversaId: string; nova: boolean; custoBrl: number }> {
  const agora = new Date()
  const ha24h = new Date(agora.getTime() - 24 * 60 * 60 * 1000).toISOString()

  if (opts.metaConversationId) {
    const { data: byMeta } = await db
      .from('whatsapp_conversas')
      .select('id, custo_estimado_brl')
      .eq('meta_conversation_id', opts.metaConversationId)
      .maybeSingle()
    if (byMeta?.id) {
      return {
        conversaId: byMeta.id,
        nova: false,
        custoBrl: Number(byMeta.custo_estimado_brl || 0),
      }
    }
  }

  const { data: aberta } = await db
    .from('whatsapp_conversas')
    .select('id, custo_estimado_brl, expira_em')
    .eq('office_id', opts.officeId)
    .eq('telefone_e164', opts.telefoneE164)
    .gte('iniciada_em', ha24h)
    .order('iniciada_em', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (aberta?.id) {
    return {
      conversaId: aberta.id,
      nova: false,
      custoBrl: Number(aberta.custo_estimado_brl || 0),
    }
  }

  const billable = opts.billable !== false
  const custo = estimarCusto(opts.categoria, billable)
  const mes = mesRefAgora(agora)
  const expira = new Date(agora.getTime() + 24 * 60 * 60 * 1000).toISOString()

  const { data: criada, error } = await db
    .from('whatsapp_conversas')
    .insert({
      office_id: opts.officeId,
      client_id: opts.clientId,
      telefone_e164: opts.telefoneE164,
      meta_conversation_id: opts.metaConversationId || null,
      categoria: opts.categoria,
      iniciada_em: agora.toISOString(),
      expira_em: expira,
      mes_ref: mes,
      custo_estimado_usd: custo.usd,
      custo_estimado_brl: custo.brl,
      billable,
    })
    .select('id')
    .single()

  if (error || !criada) {
    throw new Error(error?.message || 'falha ao criar conversa whatsapp')
  }

  await incrementarUsoMensal(db, opts.officeId, mes, custo.brl)

  return { conversaId: criada.id, nova: true, custoBrl: custo.brl }
}

async function incrementarUsoMensal(
  db: AdminClient,
  officeId: string,
  mesRef: string,
  custoBrl: number,
): Promise<void> {
  const { data: atual } = await db
    .from('whatsapp_uso_mensal')
    .select('id, conversas_count, custo_estimado_brl')
    .eq('office_id', officeId)
    .eq('mes_ref', mesRef)
    .maybeSingle()

  if (atual?.id) {
    await db
      .from('whatsapp_uso_mensal')
      .update({
        conversas_count: Number(atual.conversas_count || 0) + 1,
        custo_estimado_brl:
          Math.round((Number(atual.custo_estimado_brl || 0) + custoBrl) * 10000) /
          10000,
        updated_at: new Date().toISOString(),
      })
      .eq('id', atual.id)
    return
  }

  await db.from('whatsapp_uso_mensal').insert({
    office_id: officeId,
    mes_ref: mesRef,
    conversas_count: 1,
    custo_estimado_brl: custoBrl,
    updated_at: new Date().toISOString(),
  })
}

export async function marcarAvisoLimite(
  db: AdminClient,
  officeId: string,
  mesRef: string,
  tipo: 'aviso_80' | 'limite',
): Promise<void> {
  const patch =
    tipo === 'aviso_80'
      ? { aviso_80_enviado_em: new Date().toISOString() }
      : { limite_atingido_em: new Date().toISOString() }

  await db
    .from('whatsapp_uso_mensal')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('office_id', officeId)
    .eq('mes_ref', mesRef)
}
