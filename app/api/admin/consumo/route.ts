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

  let lawyersQuery = admin
    .from('lawyers')
    .select(
      'id, name, email, plan, office_id, docs_trial_used, docs_used_total, docs_limit, trial_expires_at, status, is_super_admin',
    )
    .order('created_at', { ascending: false })
    .limit(500)

  if (officeId) {
    lawyersQuery = lawyersQuery.eq('office_id', officeId)
  }

  const { data: lawyers, error } = await lawyersQuery
  if (error) {
    return Response.json({ error: error.message }, { status: 500 })
  }

  const ids = (lawyers || []).map((l) => l.id)
  const officeIds = Array.from(
    new Set(
      (lawyers || [])
        .map((l) => l.office_id as string | null)
        .filter((id): id is string => Boolean(id)),
    ),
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
  const rows = (lawyers || []).map((l) => {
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
    // Alertas ≥80%: exclui cota ilimitada (Enterprise) e super admin
    const perto = !ilimitado && !isSuper && (pctPet >= 80 || pctMsg >= 80)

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
    (r) => r.pertoDoLimite && !r.ilimitado && !r.isSuperAdmin,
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
