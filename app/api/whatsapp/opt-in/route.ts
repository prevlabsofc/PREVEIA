/**
 * POST /api/whatsapp/opt-in — registra opt-in WhatsApp (LGPD).
 *
 * Autenticado (ficha/cadastro): { client_id, telefone?, origem? }
 * Público via token de aceite: { aceite_token, aceitar: true }
 */

import {
  hashTokenAceite,
  ipDaRequisicao,
  tokenFormatoValido,
  userAgentDaRequisicao,
} from '@/lib/aprovacao-cliente'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { tryCreateAdminClient } from '@/lib/supabase/admin'
import { registrarConsentimento } from '@/lib/whatsapp/consentimento'
import { telefoneParaE164 } from '@/lib/whatsapp/telefone'
import type { WhatsAppConsentOrigem } from '@/lib/whatsapp/tipos'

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

  // Fluxo público: token de aceite formal
  const aceiteToken =
    typeof body?.aceite_token === 'string' ? body.aceite_token.trim() : ''
  if (aceiteToken) {
    if (!tokenFormatoValido(aceiteToken) || body?.aceitar !== true) {
      return Response.json({ error: 'dados_invalidos' }, { status: 400 })
    }

    const hash = hashTokenAceite(aceiteToken)
    const { data: aprov } = await admin
      .from('aprovacoes_cliente')
      .select('id, client_id, office_id, status, snapshot')
      .eq('token_hash', hash)
      .maybeSingle()

    if (!aprov || (aprov.status !== 'aceito' && aprov.status !== 'pendente')) {
      return Response.json({ error: 'link_indisponivel' }, { status: 404 })
    }

    const clientId = String(aprov.client_id || '')
    if (!clientId) {
      return Response.json({ error: 'link_indisponivel' }, { status: 404 })
    }

    const { data: client } = await admin
      .from('clients')
      .select('id, office_id, whatsapp, phone')
      .eq('id', clientId)
      .maybeSingle()

    if (!client) {
      return Response.json({ error: 'cliente_nao_encontrado' }, { status: 404 })
    }

    const snap = aprov.snapshot as { telefone?: string | null } | null
    const telefone =
      telefoneParaE164(client.whatsapp || client.phone || snap?.telefone || '') ||
      ''

    if (!telefone) {
      return Response.json({ error: 'telefone_invalido' }, { status: 400 })
    }

    const result = await registrarConsentimento(admin, {
      clientId,
      officeId: client.office_id || (aprov.office_id as string | null),
      telefone,
      status: 'opted_in',
      origem: 'portal_aceite',
      ip,
      userAgent: ua,
    })

    if (!result.ok) {
      return Response.json({ error: result.erro }, { status: 400 })
    }
    return Response.json({ ok: true, status: 'opted_in' })
  }

  // Fluxo autenticado (escritório)
  const contexto = await sessaoComAcesso(req)
  if (!contexto) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  const clientId =
    typeof body?.client_id === 'string' ? body.client_id.trim() : ''
  if (!clientId) {
    return Response.json({ error: 'client_id obrigatório' }, { status: 400 })
  }

  const { data: client } = await admin
    .from('clients')
    .select('id, office_id, whatsapp, phone')
    .eq('id', clientId)
    .maybeSingle()

  if (!client) {
    return Response.json({ error: 'cliente_nao_encontrado' }, { status: 404 })
  }

  const officeId = contexto.acesso.officeId
  if (
    client.office_id &&
    officeId &&
    client.office_id !== officeId
  ) {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }

  const telefoneRaw =
    typeof body?.telefone === 'string' && body.telefone.trim()
      ? body.telefone
      : client.whatsapp || client.phone || ''

  const telefone = telefoneParaE164(telefoneRaw)
  if (!telefone) {
    return Response.json({ error: 'telefone_invalido' }, { status: 400 })
  }

  const origemRaw =
    typeof body?.origem === 'string' ? body.origem.trim() : 'ficha'
  const origem: WhatsAppConsentOrigem =
    origemRaw === 'cadastro' ||
    origemRaw === 'ficha' ||
    origemRaw === 'portal_aceite'
      ? origemRaw
      : 'ficha'

  const result = await registrarConsentimento(admin, {
    clientId,
    officeId: client.office_id || officeId,
    telefone,
    status: 'opted_in',
    origem,
    ip,
    userAgent: ua,
    meta: { registrado_por: contexto.sessao.user.id },
  })

  if (!result.ok) {
    return Response.json({ error: result.erro }, { status: 400 })
  }

  return Response.json({ ok: true, status: 'opted_in' })
}
