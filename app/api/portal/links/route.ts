import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { enviarEmailPortal } from '@/lib/portal/email'
import {
  garantirChecklistPadrao,
  garantirEtapasPadrao,
} from '@/lib/portal/seed'
import {
  carregarClienteDoEscritorio,
} from '@/lib/portal/server'
import {
  estaExpirado,
  expiresEmDias,
  gerarTokenPortal,
  hashTokenPortal,
  montarSnapshotPortal,
  urlPublicaPortal,
} from '@/lib/portal/tokens'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function adminClient(): SupabaseClient {
  return createAdminClient()
}

type LinhaLink = {
  id: string
  status: string
  created_at: string
  expires_at: string
  revoked_at: string | null
  identity_confirmed_at: string | null
  lgpd_aceito_em: string | null
}

/** Lista links recentes do cliente (escritório autenticado). */
export async function GET(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const clientId = new URL(req.url).searchParams.get('client_id') || ''
  if (!UUID.test(clientId)) {
    return Response.json({ error: 'id_invalido' }, { status: 400 })
  }

  const { sessao, acesso } = contexto
  if (!acesso.acessoTotal && !acesso.legado) {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }

  const cliente = await carregarClienteDoEscritorio(
    sessao.supabase,
    clientId,
    sessao.user.id,
  )
  if (!cliente) return Response.json({ error: 'nao_encontrado' }, { status: 404 })

  const { data } = await sessao.supabase
    .from('portal_cliente_links')
    .select(
      'id, status, created_at, expires_at, revoked_at, identity_confirmed_at, lgpd_aceito_em',
    )
    .eq('client_id', clientId)
    .order('created_at', { ascending: false })
    .limit(8)

  const itens = ((data as LinhaLink[]) || []).map((a) => ({
    id: a.id,
    status:
      a.status === 'ativo' && estaExpirado(a.expires_at) ? 'expirado' : a.status,
    created_at: a.created_at,
    expires_at: a.expires_at,
    identity_confirmed_at: a.identity_confirmed_at,
    lgpd_aceito_em: a.lgpd_aceito_em,
  }))

  return Response.json(
    { links: itens },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}

/**
 * Gera link do portal: token aleatório, só hash no banco + snapshot.
 * Revoga links ativos anteriores do mesmo cliente.
 */
export async function POST(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const { sessao, acesso } = contexto
  if (!acesso.acessoTotal && !acesso.legado) {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }

  const body = await req.json().catch(() => ({}))
  const clientId = typeof body?.client_id === 'string' ? body.client_id : ''
  if (!UUID.test(clientId)) {
    return Response.json({ error: 'id_invalido' }, { status: 400 })
  }

  const validadeDias =
    typeof body?.validade_dias === 'number' &&
    body.validade_dias >= 1 &&
    body.validade_dias <= 90
      ? Math.floor(body.validade_dias)
      : undefined

  const cliente = await carregarClienteDoEscritorio(
    sessao.supabase,
    clientId,
    sessao.user.id,
  )
  if (!cliente) return Response.json({ error: 'nao_encontrado' }, { status: 404 })

  const officeId = cliente.office_id || acesso.officeId || null

  const { data: lawyer } = await sessao.supabase
    .from('lawyers')
    .select('name, office_name, office_id')
    .eq('id', sessao.user.id)
    .maybeSingle()

  let escritorioNome = lawyer?.office_name || lawyer?.name || null
  let escritorioLogo: string | null = null
  if (officeId) {
    const { data: office } = await sessao.supabase
      .from('offices')
      .select('nome, logo_url')
      .eq('id', officeId)
      .maybeSingle()
    if (office?.nome) escritorioNome = office.nome
    escritorioLogo = office?.logo_url || null
  }

  const snapshot = montarSnapshotPortal(cliente, {
    escritorioNome,
    escritorioLogoUrl: escritorioLogo,
    advogadoNome: lawyer?.name || acesso.nome || null,
  })

  if (!snapshot.tem_cpf && !snapshot.tem_nascimento) {
    return Response.json(
      {
        error: 'sem_identidade',
        message:
          'Cadastre CPF ou data de nascimento do cliente para gerar o link (confirmação de identidade).',
      },
      { status: 400 },
    )
  }

  const token = gerarTokenPortal()
  const tokenHash = hashTokenPortal(token)
  const expiresAt = expiresEmDias(validadeDias)
  const agora = new Date().toISOString()

  const insertPayload = {
    client_id: clientId,
    office_id: officeId,
    token_hash: tokenHash,
    status: 'ativo' as const,
    snapshot,
    expires_at: expiresAt,
    created_by: sessao.user.id,
  }

  const sb = adminClient()

  await sb
    .from('portal_cliente_links')
    .update({ status: 'revogado', revoked_at: agora })
    .eq('client_id', clientId)
    .eq('status', 'ativo')

  const { data: criada, error } = await sb
    .from('portal_cliente_links')
    .insert(insertPayload)
    .select('id, status, created_at, expires_at')
    .single()

  if (error || !criada) {
    return Response.json({ error: 'falha_criar' }, { status: 500 })
  }

  await garantirChecklistPadrao(sb, {
    clientId,
    officeId,
    createdBy: sessao.user.id,
    tipoBeneficio: cliente.zone,
  })
  await garantirEtapasPadrao(sb, {
    clientId,
    officeId,
    updatedBy: sessao.user.id,
  })

  const url = urlPublicaPortal(token)
  let emailEnviado = false
  if (body?.enviar_email === true && snapshot.email) {
    emailEnviado = await enviarEmailPortal({
      to: snapshot.email,
      nomeCliente: snapshot.nome,
      escritorio: snapshot.escritorio_nome,
      url,
    })
  }

  return Response.json(
    {
      ok: true,
      id: criada.id,
      status: criada.status,
      url,
      expires_at: criada.expires_at,
      created_at: criada.created_at,
      email_enviado: emailEnviado,
      telefone: snapshot.telefone,
      email: snapshot.email,
      nome: snapshot.nome,
      snapshot,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
