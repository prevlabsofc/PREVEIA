import type { SupabaseClient } from '@supabase/supabase-js'

export type AcaoPortalAcesso =
  | 'abrir'
  | 'identidade_ok'
  | 'identidade_falha'
  | 'lgpd_aceite'
  | 'upload'
  | 'arquivo_url'
  | 'revogado'

/** Soft-fail: não bloqueia o fluxo se a tabela ainda não existir. */
export async function registrarAcessoPortal(
  admin: SupabaseClient,
  opts: {
    linkId: string
    clientId: string
    officeId?: string | null
    acao: AcaoPortalAcesso
    ip?: string | null
    userAgent?: string | null
    meta?: Record<string, unknown>
  },
): Promise<void> {
  const { error } = await admin.from('portal_cliente_acessos').insert({
    link_id: opts.linkId,
    client_id: opts.clientId,
    office_id: opts.officeId ?? null,
    acao: opts.acao,
    ip: opts.ip ?? null,
    user_agent: opts.userAgent ?? null,
    meta: opts.meta ?? {},
  })

  if (
    error &&
    !/does not exist|schema cache|Could not find|relation/i.test(error.message)
  ) {
    console.warn('[portal] falha ao registrar acesso:', error.message)
  }
}
