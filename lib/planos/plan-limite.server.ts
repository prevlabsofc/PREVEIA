/**
 * Respostas HTTP / analytics de limite de plano — só no servidor.
 */

import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import { trackServerEvent } from '@/lib/analytics/server'
import { carregarPermissoesUsuario } from '@/lib/permissions/office-roles'
import type { CotaErro } from '@/lib/planos/cota'
import { LIMITES_POR_PLANO, normalizarPlano } from '@/lib/planos/limites'
import type { TipoCota } from '@/lib/planos/limites'
import {
  PLAN_LIMIT_REACHED,
  RECURSO_LABEL,
  dataRenovacaoCotaMensal,
  escopoCotaParaPlano,
  recursoRenovaMensalmente,
  recursoTemPacoteAvulso,
  tipoCotaParaRecurso,
  type EscopoPlanoLimite,
  type PlanLimitReachedBody,
  type RecursoPlano,
} from '@/lib/planos/plan-limite'

export async function resolverPodeAlterarPlano(
  supabase: SupabaseClient | null,
  userId: string,
  officeId: string | null | undefined,
): Promise<boolean> {
  if (!supabase) return true
  try {
    const perms = await carregarPermissoesUsuario(
      supabase,
      userId,
      officeId || null,
    )
    if (!perms.officeId) return true
    return Boolean(perms.isDono || perms.isOwner)
  } catch {
    return true
  }
}

export type MontarPlanLimitOpts = {
  recurso: RecursoPlano
  planoAtual: string | null | undefined
  usado: number
  limite: number
  userId: string
  officeId?: string | null
  supabase?: SupabaseClient | null
  /** Override; se omitido, deriva do plano. */
  escopo?: EscopoPlanoLimite
  renova_em?: string | null
  codigo?: 'cota_esgotada' | 'trial_expirado'
  tipo?: TipoCota
  message?: string
}

export async function corpoPlanLimiteAtingido(
  opts: MontarPlanLimitOpts,
): Promise<PlanLimitReachedBody> {
  const plan = normalizarPlano(opts.planoAtual)
  const escopoCota = LIMITES_POR_PLANO[plan].escopoCota
  const escopo =
    opts.escopo ??
    (opts.recurso === 'equipe' ||
    opts.recurso === 'whatsapp' ||
    opts.recurso === 'importacoes'
      ? 'escritorio'
      : opts.recurso === 'memoria'
        ? 'usuario'
        : escopoCotaParaPlano(escopoCota))

  const renova =
    opts.renova_em !== undefined
      ? opts.renova_em
      : recursoRenovaMensalmente(opts.recurso) &&
          !(plan === 'trial' && opts.recurso === 'peticoes')
        ? dataRenovacaoCotaMensal()
        : null

  const pode = await resolverPodeAlterarPlano(
    opts.supabase ?? null,
    opts.userId,
    opts.officeId,
  )

  return {
    code: PLAN_LIMIT_REACHED,
    recurso: opts.recurso,
    plano_atual: plan,
    usado: opts.usado,
    limite: opts.limite,
    renova_em: renova,
    escopo,
    pode_alterar_plano: pode,
    codigo: opts.codigo || 'cota_esgotada',
    tipo: opts.tipo,
    message: opts.message,
    label: RECURSO_LABEL[opts.recurso],
    escopo_cota: escopo === 'escritorio' ? 'office' : 'user',
    podeComprarPacote: recursoTemPacoteAvulso(opts.recurso) && plan !== 'trial',
  }
}

/** A partir de CotaErro (petições/mensagens/anexos/contratos). */
export async function corpoPlanLimiteDeCota(opts: {
  resultado: CotaErro
  userId: string
  officeId?: string | null
  supabase?: SupabaseClient | null
}): Promise<PlanLimitReachedBody> {
  const plan = normalizarPlano(opts.resultado.consumo?.plan)
  const recurso = tipoCotaParaRecurso(opts.resultado.tipo)
  return corpoPlanLimiteAtingido({
    recurso,
    planoAtual: plan,
    usado: opts.resultado.usado ?? 0,
    limite: opts.resultado.limite ?? 0,
    userId: opts.userId,
    officeId: opts.officeId,
    supabase: opts.supabase,
    escopo: opts.resultado.consumo?.escopoCota
      ? escopoCotaParaPlano(opts.resultado.consumo.escopoCota)
      : undefined,
    codigo:
      opts.resultado.codigo === 'trial_expirado'
        ? 'trial_expirado'
        : 'cota_esgotada',
    tipo: opts.resultado.tipo,
    message: opts.resultado.message,
    renova_em:
      plan === 'trial' && recurso === 'peticoes'
        ? null
        : dataRenovacaoCotaMensal(),
  })
}

export async function respostaPlanLimiteAtingido(opts: {
  body?: PlanLimitReachedBody | MontarPlanLimitOpts | CotaErro
  userId?: string
  officeId?: string | null
  supabase?: SupabaseClient | null
  distinctId?: string | null
  /** Atalho a partir de CotaErro (petições/mensagens/anexos/contratos). */
  resultado?: CotaErro
}): Promise<Response> {
  let body: PlanLimitReachedBody

  if (opts.resultado) {
    body = await corpoPlanLimiteDeCota({
      resultado: opts.resultado,
      userId: opts.userId || 'anonymous',
      officeId: opts.officeId,
      supabase: opts.supabase,
    })
  } else if (
    opts.body &&
    typeof opts.body === 'object' &&
    'code' in opts.body &&
    (opts.body as PlanLimitReachedBody).code === PLAN_LIMIT_REACHED
  ) {
    body = opts.body as PlanLimitReachedBody
  } else if (
    opts.body &&
    typeof opts.body === 'object' &&
    'ok' in opts.body &&
    (opts.body as CotaErro).ok === false
  ) {
    body = await corpoPlanLimiteDeCota({
      resultado: opts.body as CotaErro,
      userId: opts.userId || 'anonymous',
      officeId: opts.officeId,
      supabase: opts.supabase,
    })
  } else if (opts.body) {
    body = await corpoPlanLimiteAtingido({
      ...(opts.body as MontarPlanLimitOpts),
      userId:
        (opts.body as MontarPlanLimitOpts).userId ||
        opts.userId ||
        'anonymous',
      supabase: opts.supabase ?? (opts.body as MontarPlanLimitOpts).supabase,
    })
  } else {
    throw new Error('respostaPlanLimiteAtingido: body ou resultado obrigatório')
  }

  try {
    trackServerEvent(
      opts.distinctId || opts.userId || 'anonymous',
      'limite_atingido',
      {
        tipo: body.recurso,
        codigo: PLAN_LIMIT_REACHED,
      },
    )
  } catch {
    /* analytics opcional */
  }

  return Response.json(body, { status: 402 })
}

/** Compat: nome antigo do chat. */
export const corpoChatLimiteAtingido = corpoPlanLimiteDeCota
export const respostaChatLimiteAtingido = async (opts: {
  resultado: CotaErro
  userId: string
  officeId?: string | null
  supabase?: SupabaseClient | null
  distinctId?: string | null
}) =>
  respostaPlanLimiteAtingido({
    resultado: opts.resultado,
    userId: opts.userId,
    officeId: opts.officeId,
    supabase: opts.supabase,
    distinctId: opts.distinctId,
  })
