import 'server-only'

/**
 * Conferência de permissão no servidor (cargo + overrides).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import {
  carregarPermissoesUsuario,
  usuarioPode,
} from '@/lib/permissions/office-roles'
import type { PermissaoKey } from '@/lib/permissions/can'
import { PERMISSOES } from '@/lib/permissions/can'

export async function usuarioTemPermissaoAcao(
  supabase: SupabaseClient,
  userId: string,
  officeId: string | null,
  permissao: PermissaoKey | null,
): Promise<{ ok: true } | { ok: false; mensagem: string }> {
  if (!permissao) return { ok: true }

  const perms = await carregarPermissoesUsuario(supabase, userId, officeId)
  if (usuarioPode(perms, permissao)) return { ok: true }

  const label = PERMISSOES[permissao] || permissao
  const cargo = perms.role?.nome || 'seu cargo'
  return {
    ok: false,
    mensagem: `Seu cargo (${cargo}) não permite esta ação: ${label}. Peça ao responsável do escritório se precisar de acesso.`,
  }
}
