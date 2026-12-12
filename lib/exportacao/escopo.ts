/**
 * Resolve escopo do Exportar tudo: dono = escritório inteiro; membro = só o permitido.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { carregarPermissoesUsuario, can } from '@/lib/permissions/office-roles'
import type { EscopoExportacao } from '@/lib/exportacao/tipos'

export async function resolverEscopoExportacao(
  supabase: SupabaseClient<Database>,
  userId: string,
  officeIdOverride?: string | null,
): Promise<EscopoExportacao | null> {
  const { data: lawyer } = await supabase
    .from('lawyers')
    .select('id, office_id')
    .eq('id', userId)
    .maybeSingle()

  if (!lawyer) return null

  const perms = await carregarPermissoesUsuario(
    supabase,
    userId,
    officeIdOverride || lawyer.office_id,
  )

  const officeId = perms.officeId || lawyer.office_id
  if (!officeId) return null

  const isOwner = perms.isOwner || perms.isDono
  const verTodos =
    isOwner || can(perms.context, 'view_all_clients')

  return {
    officeId,
    lawyerId: userId,
    isOwner,
    escopo: isOwner ? 'escritorio' : 'membro',
    verTodosClientes: verTodos,
  }
}
