/**
 * POST /api/whatsapp/opt-out — para de receber WhatsApp (LGPD).
 * Público: { token } assinado (link do template / página /whatsapp/parar).
 * Autenticado: { client_id }.
 */

import {
  ipDaRequisicao,
  userAgentDaRequisicao,
} from '@/lib/aprovacao-cliente'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { tryCreateAdminClient } from '@/lib/supabase/admin'
import { registrarConsentimento } from '@/lib/whatsapp/consentimento'
import { verificarTokenOptOutWhatsApp } from '@/lib/whatsapp/opt-out-token'
import { telefoneParaE164 } from '@/lib/whatsapp/telefone'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const admin = tryCreateAdminClient()
  if (!admin) {
    return Response.json({ error: 'config' }, { status: 503 })
  }

  const body = await req.json().catch(() => ({}))
  const ip = ipDaRequisicao(req)
  const ua = userAgentDaRequisicao(req)

  const token = typeof body?.token === 'string' ? body.token.trim() : ''
  if (token) {
    const check = verificarTokenOptOutWhatsApp(token)
    if (!check.ok) {
      return Response.json({ error: check.erro }, { status: 400 })
    }

    const { data: client } = await admin
      .from('clients')
      .select('id, office_id, whatsapp, phone')
      .eq('id', check.clientId)
      .maybeSingle()

    if (!client) {
      return Response.json({ error: 'cliente_nao_encontrado' }, { status: 404 })
    }

    const telefone =
      telefoneParaE164(client.whatsapp || client.phone) || '5500000000000'

    const result = await registrarConsentimento(admin, {
      clientId: client.id,
      officeId: client.office_id,
      telefone,
      status: 'opted_out',
      origem: 'opt_out_link',
      ip,
      userAgent: ua,
    })

    if (!result.ok) {
      return Response.json({ error: result.erro }, { status: 400 })
    }
    return Response.json({ ok: true, status: 'opted_out' })
  }

  const contexto = await sessaoComAcesso(req)
  if (!contexto) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  const clientId =
    typeof body?.client_id === 'string' ? body.client_id.trim() : ''
  if (!clientId) {
    return Response.json({ error: 'token ou client_id obrigatório' }, { status: 400 })
  }

  const { data: client } = await admin
    .from('clients')
    .select('id, office_id, whatsapp, phone')
    .eq('id', clientId)
    .maybeSingle()

  if (!client) {
    return Response.json({ error: 'cliente_nao_encontrado' }, { status: 404 })
  }

  if (
    client.office_id &&
    contexto.acesso.officeId &&
    client.office_id !== contexto.acesso.officeId
  ) {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }

  const telefone =
    telefoneParaE164(client.whatsapp || client.phone) || '5500000000000'

  const result = await registrarConsentimento(admin, {
    clientId: client.id,
    officeId: client.office_id || contexto.acesso.officeId,
    telefone,
    status: 'opted_out',
    origem: 'ficha',
    ip,
    userAgent: ua,
    meta: { registrado_por: contexto.sessao.user.id },
  })

  if (!result.ok) {
    return Response.json({ error: result.erro }, { status: 400 })
  }

  return Response.json({ ok: true, status: 'opted_out' })
}
