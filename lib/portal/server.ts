import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import { asRows } from '@/lib/supabase/as-db-patch'
import {
  estaExpirado,
  hashTokenPortal,
  tokenFormatoValido,
  type ClienteParaPortal,
  type SnapshotPortal,
} from '@/lib/portal/tokens'
import type { StatusPortalLink } from '@/lib/portal/shared'

export type PortalLinkRow = {
  id: string
  client_id: string
  office_id: string | null
  token_hash: string
  status: StatusPortalLink
  expires_at: string
  created_by: string | null
  created_at: string
  revoked_at: string | null
  identity_confirmed_at: string | null
  identity_method: string | null
  lgpd_aceito_em: string | null
  lgpd_aceito_ip: string | null
  lgpd_versao: string | null
  snapshot: SnapshotPortal
}

export type ClientePortalCompleto = ClienteParaPortal & {
  office_id?: string | null
  lawyer_id?: string | null
  assigned_lawyer_id?: string | null
  zone?: string | null
}

export function adminPortal(): SupabaseClient {
  return createAdminClient()
}

export async function carregarClienteDoEscritorio(
  supabase: SupabaseClient,
  clientId: string,
  lawyerId: string,
): Promise<ClientePortalCompleto | null> {
  const { data, error } = await supabase.rpc('cliente_visivel', { p_id: clientId })
  if (!error) {
    const linha = (Array.isArray(data) ? data[0] : null) as ClientePortalCompleto | null
    if (linha?.id) return linha
  }

  const { data: legado } = await supabase
    .from('clients')
    .select(
      'id, name, cpf, birth_date, email, phone, whatsapp, zone, office_id, lawyer_id, assigned_lawyer_id',
    )
    .eq('id', clientId)
    .eq('lawyer_id', lawyerId)
    .maybeSingle()

  return (legado as ClientePortalCompleto) ?? null
}

export async function buscarLinkPorToken(
  token: string,
): Promise<PortalLinkRow | null> {
  if (!tokenFormatoValido(token)) return null
  const hash = hashTokenPortal(token)
  const admin = adminPortal()
  const { data } = await admin
    .from('portal_cliente_links')
    .select(
      'id, client_id, office_id, token_hash, status, expires_at, created_by, created_at, revoked_at, identity_confirmed_at, identity_method, lgpd_aceito_em, lgpd_aceito_ip, lgpd_versao, snapshot',
    )
    .eq('token_hash', hash)
    .maybeSingle()

  if (!data) return null
  return asRows<PortalLinkRow>(data)
}

/** Marca como expirado se passou da validade; devolve status efetivo. */
export async function statusEfetivoLink(
  link: PortalLinkRow,
): Promise<StatusPortalLink> {
  if (link.status === 'revogado') return 'revogado'
  if (link.status === 'expirado' || estaExpirado(link.expires_at)) {
    if (link.status === 'ativo') {
      await adminPortal()
        .from('portal_cliente_links')
        .update({ status: 'expirado' })
        .eq('id', link.id)
        .eq('status', 'ativo')
    }
    return 'expirado'
  }
  return 'ativo'
}

export async function carregarClienteAdmin(
  clientId: string,
): Promise<ClientePortalCompleto | null> {
  const admin = adminPortal()
  const { data } = await admin
    .from('clients')
    .select(
      'id, name, cpf, birth_date, email, phone, whatsapp, zone, office_id, lawyer_id, assigned_lawyer_id',
    )
    .eq('id', clientId)
    .maybeSingle()
  return (data as ClientePortalCompleto) ?? null
}

export function responsavelDoCliente(
  cliente: ClientePortalCompleto,
): string | null {
  return (
    cliente.assigned_lawyer_id ||
    cliente.lawyer_id ||
    null
  )
}
