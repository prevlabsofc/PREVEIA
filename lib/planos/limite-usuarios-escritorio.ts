/**
 * Limite de usuários ativos por escritório (ex.: Pequeno = 3).
 * Equipe só a partir do plano Pequeno (Autônomo/Trial = 1 assento).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import {
  LIMITES_POR_PLANO,
  limitesDoPlano,
  normalizarPlano,
  type PlanoLimiteId,
} from '@/lib/planos/limites'
import { resolverOfficeAssinatura } from '@/lib/planos/cota'

export type LimiteUsuariosResultado =
  | { ok: true; usados: number; limite: number | null; plan: PlanoLimiteId }
  | {
      ok: false
      codigo: 'limite_usuarios_plano' | 'equipe_plano_indisponivel'
      usados: number
      limite: number
      plan: PlanoLimiteId
      planNome: string
      upgradePara: 'plus' | 'premium'
      upgradeNome: string
      message: string
    }

async function planoEfetivoDoEscritorio(
  admin: SupabaseClient,
  officeId: string,
): Promise<PlanoLimiteId> {
  const raiz = (await resolverOfficeAssinatura(admin, officeId)) || officeId

  const { data: office } = await admin
    .from('offices')
    .select('owner_id')
    .eq('id', raiz)
    .maybeSingle()

  if (office?.owner_id) {
    const { data: owner } = await admin
      .from('lawyers')
      .select('plan')
      .eq('id', office.owner_id)
      .maybeSingle()
    if (owner?.plan) return normalizarPlano(owner.plan)
  }

  // Fallback: maior plano entre membros ativos do escritório alvo
  const { data: members } = await admin
    .from('office_members')
    .select('lawyer_id')
    .eq('office_id', officeId)

  const ids = (members || []).map((m) => m.lawyer_id as string)
  if (!ids.length) return 'trial'

  const { data: lawyers } = await admin
    .from('lawyers')
    .select('plan')
    .in('id', ids)

  const ordem: PlanoLimiteId[] = [
    'enterprise',
    'premium',
    'plus',
    'starter',
    'trial',
  ]
  for (const p of ordem) {
    if ((lawyers || []).some((l) => normalizarPlano(l.plan) === p)) return p
  }
  return 'trial'
}

/** Conta membros ativos + convites pendentes (assentos reservados). */
export async function contarAssentosEscritorio(
  admin: SupabaseClient,
  officeId: string,
  opts?: { excluirInviteId?: string | null },
): Promise<{ ativos: number; pendentes: number; total: number }> {
  const { data: members } = await admin
    .from('office_members')
    .select('lawyer_id')
    .eq('office_id', officeId)

  const ids = (members || []).map((m) => m.lawyer_id as string)
  let ativos = 0
  if (ids.length) {
    const { data: lawyers } = await admin
      .from('lawyers')
      .select('id, status')
      .in('id', ids)
    ativos = (lawyers || []).filter((l) => {
      const st = String(l.status || 'active').toLowerCase()
      return st === 'active' || st === 'ativo' || !l.status
    }).length
  }

  const nowIso = new Date().toISOString()
  let invQ = admin
    .from('office_invites')
    .select('id, status, expires_at, used')
    .eq('office_id', officeId)
    .eq('used', false)
    .in('status', ['pendente'])

  if (opts?.excluirInviteId) {
    invQ = invQ.neq('id', opts.excluirInviteId)
  }

  const { data: invites } = await invQ
  const pendentes = (invites || []).filter((inv) => {
    if (inv.expires_at && String(inv.expires_at) < nowIso) return false
    return true
  }).length

  return { ativos, pendentes, total: ativos + pendentes }
}

/**
 * Valida se o escritório ainda pode convidar (respeita maxUsuariosAtivos do plano).
 * Regenerar/reenviar: passe excluirInviteId para não contar o convite substituído.
 */
export async function checarLimiteUsuariosConvite(
  admin: SupabaseClient,
  officeId: string,
  opts?: { excluirInviteId?: string | null },
): Promise<LimiteUsuariosResultado> {
  const plan = await planoEfetivoDoEscritorio(admin, officeId)
  const limites = limitesDoPlano(plan)
  const max = limites.maxUsuariosAtivos
  const { total } = await contarAssentosEscritorio(admin, officeId, opts)

  if (max == null) {
    return { ok: true, usados: total, limite: null, plan }
  }

  if (total >= max) {
    const semEquipe = plan === 'starter' || plan === 'trial'
    if (semEquipe) {
      return {
        ok: false,
        codigo: 'equipe_plano_indisponivel',
        usados: total,
        limite: max,
        plan,
        planNome: LIMITES_POR_PLANO[plan].nome,
        upgradePara: 'plus',
        upgradeNome: LIMITES_POR_PLANO.plus.nome,
        message: 'Disponível a partir do plano Pequeno',
      }
    }

    return {
      ok: false,
      codigo: 'limite_usuarios_plano',
      usados: total,
      limite: max,
      plan,
      planNome: LIMITES_POR_PLANO[plan].nome,
      upgradePara: 'premium',
      upgradeNome: LIMITES_POR_PLANO.premium.nome,
      message: `O plano ${LIMITES_POR_PLANO[plan].nome} permite até ${max} usuários ativos. Faça upgrade para o ${LIMITES_POR_PLANO.premium.nome} para convidar mais pessoas.`,
    }
  }

  return { ok: true, usados: total, limite: max, plan }
}
