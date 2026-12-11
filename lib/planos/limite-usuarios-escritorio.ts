/**
 * Limite de usuários ativos por escritório (ex.: Pequeno = 3).
 * Equipe só a partir do plano Pequeno (Autônomo/Trial = 1 assento).
 * Plano efetivo = assinatura do escritório (dono), via obterPlanoEfetivo.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import {
  LIMITES_POR_PLANO,
  limitesDoPlano,
  obterPlanoEfetivo,
  type PlanoLimiteId,
} from '@/lib/planos/limites'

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

/** Conta só membros ativos do escritório (ignora convites expirados/pendentes). */
export async function contarAssentosEscritorio(
  admin: SupabaseClient,
  officeId: string,
  _opts?: { excluirInviteId?: string | null },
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

  return { ativos, pendentes: 0, total: ativos }
}

/**
 * Valida se o escritório ainda pode convidar (respeita maxUsuariosAtivos do plano).
 * Super admin e Enterprise: sem teto / sem bloqueio.
 */
export async function checarLimiteUsuariosConvite(
  admin: SupabaseClient,
  officeId: string,
  opts?: { excluirInviteId?: string | null; isSuperAdmin?: boolean },
): Promise<LimiteUsuariosResultado> {
  const efetivo = await obterPlanoEfetivo(officeId, admin)
  const plan = efetivo.planId
  const { total } = await contarAssentosEscritorio(admin, officeId, opts)

  if (opts?.isSuperAdmin || plan === 'enterprise') {
    return { ok: true, usados: total, limite: null, plan }
  }

  const limites = limitesDoPlano(plan)
  const max = limites.maxUsuariosAtivos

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
        message: `Disponível a partir do plano Pequeno. Plano atual: ${LIMITES_POR_PLANO[plan].nome}`,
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
