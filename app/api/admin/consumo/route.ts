/**
 * GET /api/admin/consumo — uso no mês x limite por advogado/escritório.
 * Super admin only.
 */

import { createAdminClient, normalizeAdminSupabaseError } from '@/lib/supabase/admin'
import { requireSuperAdminRequest } from '@/lib/auth/require-super-admin-request'
import {
  LIMITES_POR_PLANO,
  limitesDoPlano,
  normalizarPlano,
  obterPlanoEfetivo,
  periodoAtualYm,
} from '@/lib/planos/limites'
import { ehContaInterna } from '@/lib/admin/conta-interna'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const gate = await requireSuperAdminRequest(req)
  if (!gate.ok) return gate.response

  let admin
  try {
    admin = createAdminClient()
  } catch (e) {
    const err = normalizeAdminSupabaseError(e)
    return Response.json({ error: err.message }, { status: 503 })
  }
  const periodo = periodoAtualYm()
  const officeId = new URL(req.url).searchParams.get('office_id')

  const lawyersSelectComFlag =
    'id, name, email, plan, office_id, docs_trial_used, docs_used_total, docs_limit, trial_expires_at, status, is_super_admin, is_conta_interna'
  const lawyersSelectSemFlag =
    'id, name, email, plan, office_id, docs_trial_used, docs_used_total, docs_limit, trial_expires_at, status, is_super_admin'

  let lawyersQuery = admin
    .from('lawyers')
    .select(lawyersSelectComFlag)
    .order('created_at', { ascending: false })
    .limit(500)

  if (officeId) {
    lawyersQuery = lawyersQuery.eq('office_id', officeId)
  }

  type LawyerConsumo = {
    id: string
    name: string | null
    email: string | null
    plan: string | null
    office_id: string | null
    docs_trial_used: number | null
    docs_used_total: number | null
    docs_limit: number | null
    trial_expires_at: string | null
    status: string | null
    is_super_admin: boolean | null
    is_conta_interna?: boolean | null
  }

  let lawyers: LawyerConsumo[] = []
  {
    const first = await lawyersQuery
    if (
      first.error &&
      /is_conta_interna|schema cache|Could not find/i.test(first.error.message)
    ) {
      let retry = admin
        .from('lawyers')
        .select(lawyersSelectSemFlag)
        .order('created_at', { ascending: false })
        .limit(500)
      if (officeId) retry = retry.eq('office_id', officeId)
      const r2 = await retry
      if (r2.error) {
        return Response.json({ error: r2.error.message }, { status: 500 })
      }
      lawyers = (r2.data || []) as LawyerConsumo[]
    } else if (first.error) {
      return Response.json({ error: first.error.message }, { status: 500 })
    } else {
      lawyers = (first.data || []) as LawyerConsumo[]
    }
  }

  const ids = lawyers.map((l) => l.id)
  const officeIds = Array.from(
    new Set(
      lawyers
        .map((l) => l.office_id)
        .filter((id): id is string => Boolean(id)),
    ),
  )

  type OfficeMetaRow = {
    id: string
    nome: string | null
    team_name: string | null
    is_conta_interna?: boolean | null
  }
  let officesRows: OfficeMetaRow[] = []
  if (officeIds.length) {
    const o1 = await admin
      .from('offices')
      .select('id, nome, team_name, is_conta_interna')
      .in('id', officeIds)
    if (o1.error && /is_conta_interna|schema cache|Could not find/i.test(o1.error.message)) {
      const o2 = await admin
        .from('offices')
        .select('id, nome, team_name')
        .in('id', officeIds)
      officesRows = (o2.data || []) as OfficeMetaRow[]
    } else {
      officesRows = (o1.data || []) as OfficeMetaRow[]
    }
  }

  const officeMeta = new Map(
    officesRows.map((o) => [
      o.id,
      {
        nome: (o.nome || o.team_name || null) as string | null,
        is_conta_interna: Boolean(o.is_conta_interna),
      },
    ]),
  )

  // Plano efetivo por escritório (assinatura do dono); cache por office_id.
  const planoPorOffice = new Map<
    string,
    Awaited<ReturnType<typeof obterPlanoEfetivo>>
  >()
  for (const oid of officeIds) {
    try {
      planoPorOffice.set(oid, await obterPlanoEfetivo(oid, admin))
    } catch (e) {
      console.error('[admin/consumo] obterPlanoEfetivo', oid, e)
    }
  }

  const officeIdsCota = Array.from(
    new Set([
      ...officeIds,
      ...Array.from(planoPorOffice.values())
        .map((p) => p.officeIdRaiz)
        .filter(Boolean),
    ]),
  )

  const { data: usosUser } = await admin
    .from('cota_uso')
    .select('user_id, office_id, escopo, peticoes, mensagens, anexos, contratos_ia')
    .eq('periodo', periodo)
    .eq('escopo', 'user')
    .in('user_id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000'])

  const { data: usosOffice } = officeIdsCota.length
    ? await admin
        .from('cota_uso')
        .select(
          'user_id, office_id, escopo, peticoes, mensagens, anexos, contratos_ia',
        )
        .eq('periodo', periodo)
        .eq('escopo', 'office')
        .in('office_id', officeIdsCota)
    : { data: [] as Array<Record<string, unknown>> }

  const usoMap = new Map(
    (usosUser || []).map((u) => [u.user_id as string, u]),
  )
  const usoOfficeMap = new Map(
    (usosOffice || []).map((u) => [u.office_id as string, u]),
  )

  const { data: pacotes } = await admin
    .from('cota_pacotes')
    .select('user_id, tipo, quantidade, quantidade_restante, pacote_id, preco_centavos, created_at')
    .in('user_id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000'])
    .order('created_at', { ascending: false })

  const pacotesPorUser = new Map<string, typeof pacotes>()
  for (const p of pacotes || []) {
    const list = pacotesPorUser.get(p.user_id as string) || []
    list.push(p)
    pacotesPorUser.set(p.user_id as string, list)
  }

  // Mesma regra de obterResumoCota, em lote (mês atual + limites canônicos).
  const rows = lawyers.map((l) => {
    const efetivo = l.office_id ? planoPorOffice.get(l.office_id as string) : null
    const plan = efetivo?.planId || normalizarPlano(l.plan)
    const limites = limitesDoPlano(plan)
    const escopo = limites.escopoCota
    const usoUser = usoMap.get(l.id)
    const officeCotaId = efetivo?.officeIdRaiz || l.office_id
    const usoOffice = officeCotaId ? usoOfficeMap.get(officeCotaId as string) : undefined
    const uso = escopo === 'office' ? usoOffice || usoUser : usoUser
    const peticoesMes = Number(uso?.peticoes) || 0
    const peticoesUsado =
      plan === 'trial'
        ? Math.max(peticoesMes, Number(l.docs_trial_used) || 0)
        : peticoesMes
    const mensagens = Number(uso?.mensagens) || 0
    const anexos = Number(uso?.anexos) || 0
    const contratosIa = Number(uso?.contratos_ia) || 0
    const isSuper = Boolean(l.is_super_admin)
    const officeInfo = l.office_id
      ? officeMeta.get(l.office_id as string)
      : undefined
    const isInterna = ehContaInterna({
      is_conta_interna: Boolean(
        (l as { is_conta_interna?: boolean | null }).is_conta_interna,
      ),
      is_super_admin: isSuper,
      email: l.email as string | null,
      name: l.name as string | null,
      office_name: officeInfo?.nome ?? null,
      office_is_conta_interna: officeInfo?.is_conta_interna ?? null,
    })
    const ilimitado =
      isSuper ||
      plan === 'enterprise' ||
      (limites.peticoes <= 0 && limites.mensagens <= 0)

    const pctPet =
      ilimitado || limites.peticoes <= 0
        ? 0
        : Math.round((peticoesUsado / limites.peticoes) * 100)
    const pctMsg =
      ilimitado || limites.mensagens <= 0
        ? 0
        : Math.round((mensagens / limites.mensagens) * 100)
    // Alertas ≥80%: exclui cota ilimitada, super admin e contas internas
    const perto =
      !ilimitado &&
      !isSuper &&
      !isInterna &&
      (pctPet >= 80 || pctMsg >= 80)

    return {
      userId: l.id,
      name: l.name,
      email: l.email,
      plan,
      planNome: efetivo?.planNome || LIMITES_POR_PLANO[plan].nome,
      escopoCota: escopo,
      officeId: l.office_id,
      status: l.status,
      trialExpiresAt: l.trial_expires_at,
      isSuperAdmin: isSuper,
      isContaInterna: isInterna,
      ilimitado,
      peticoes: { usado: peticoesUsado, limite: limites.peticoes, pct: pctPet },
      mensagens: { usado: mensagens, limite: limites.mensagens, pct: pctMsg },
      anexos: { usado: anexos, limite: limites.anexos },
      contratosIa: { usado: contratosIa, limite: limites.contratosIa },
      pertoDoLimite: perto,
      pacotes: pacotesPorUser.get(l.id) || [],
    }
  })

  const pertoDoLimite = rows.filter(
    (r) =>
      r.pertoDoLimite &&
      !r.ilimitado &&
      !r.isSuperAdmin &&
      !r.isContaInterna,
  )
  const offices = new Map<
    string,
    {
      officeId: string
      membros: number
      perto: number
      peticoes: number
      escopoCota: string
    }
  >()
  for (const r of rows) {
    if (!r.officeId) continue
    const cur = offices.get(r.officeId) || {
      officeId: r.officeId,
      membros: 0,
      perto: 0,
      peticoes: 0,
      escopoCota: r.escopoCota,
    }
    cur.membros += 1
    if (r.pertoDoLimite) cur.perto += 1
    // Cota office: não soma N vezes o mesmo contador compartilhado
    if (r.escopoCota === 'office') {
      cur.peticoes = r.peticoes.usado
      cur.escopoCota = 'office'
    } else {
      cur.peticoes += r.peticoes.usado
    }
    offices.set(r.officeId, cur)
  }

  return Response.json({
    periodo,
    total: rows.length,
    pertoDoLimite: pertoDoLimite.length,
    porEscritorio: Array.from(offices.values()),
    usuarios: rows,
    alertas: pertoDoLimite.slice(0, 50),
  })
}
