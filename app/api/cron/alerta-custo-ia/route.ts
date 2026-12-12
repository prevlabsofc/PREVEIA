import { Resend } from 'resend'
import {
  createAdminClient,
  normalizeAdminSupabaseError,
  tryCreateAdminClient,
} from '@/lib/supabase/admin'
import { requireSuperAdminRequest } from '@/lib/auth/require-super-admin-request'
import { custoMaxPrevistoPlano } from '@/lib/ia/modelos'
import { logResendError, RESEND_REPLY_TO, resendFromEmail } from '@/lib/resend-from'
import { LIMITES_POR_PLANO, normalizarPlano } from '@/lib/planos/limites'
import type { Json } from '@/lib/supabase/database.types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

function autorizarCron(req: Request): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const auth = req.headers.get('authorization') || ''
  const bearer = auth.replace(/^Bearer\s+/i, '').trim()
  const header = req.headers.get('x-cron-secret') || ''
  return bearer === secret || header === secret
}

function adminEmail(): string {
  return (
    process.env.RESEND_ADMIN_EMAIL?.trim() ||
    process.env.SUPER_ADMIN_EMAIL?.trim() ||
    ''
  )
}

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10)
}

function mesRef(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

type UsageRow = {
  office_id: string | null
  user_id: string | null
  custo_brl: number | null
  created_at: string
}

/**
 * Cron diário — alerta de custo de IA:
 * (a) escritório acima do custo máximo previsto do plano no mês;
 * (b) gasto total do dia > 2× média dos últimos 7 dias.
 */
export async function GET(req: Request) {
  const url = new URL(req.url)
  const dry = url.searchParams.get('dry') === '1' || url.searchParams.get('dry') === 'true'

  if (dry) {
    const gate = await requireSuperAdminRequest(req)
    if (!gate.ok) return gate.response
  } else {
    if (!process.env.CRON_SECRET) {
      return Response.json(
        { error: 'CRON_SECRET não configurado no ambiente' },
        { status: 503 },
      )
    }
    if (!autorizarCron(req)) {
      return Response.json({ error: 'unauthorized' }, { status: 401 })
    }
  }

  if (!tryCreateAdminClient()) {
    return Response.json({ error: 'SUPABASE_SERVICE_ROLE_KEY ausente' }, { status: 503 })
  }

  try {
    const admin = createAdminClient()
    const agora = new Date()
    const inicioMes = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), 1))
    const inicio8d = new Date(agora.getTime() - 8 * 24 * 60 * 60 * 1000)

    const { data: rows, error } = await admin
      .from('ia_usage')
      .select('office_id, user_id, custo_brl, created_at')
      .gte('created_at', inicio8d.toISOString())
      .limit(50000)

    if (error) {
      return Response.json({ error: error.message }, { status: 500 })
    }

    const lista = (rows || []) as UsageRow[]
    const hojeStr = ymd(agora)
    const mes = mesRef(agora)

    // --- (a) custo mensal por escritório vs teto do plano ---
    const custoMesPorOffice = new Map<string, number>()
    const custoMesPorUser = new Map<string, number>()

    for (const r of lista) {
      const created = new Date(r.created_at)
      if (created < inicioMes) continue
      const c = Number(r.custo_brl) || 0
      if (r.office_id) {
        custoMesPorOffice.set(
          r.office_id,
          (custoMesPorOffice.get(r.office_id) || 0) + c,
        )
      }
      if (r.user_id) {
        custoMesPorUser.set(r.user_id, (custoMesPorUser.get(r.user_id) || 0) + c)
      }
    }

    const officeIds = [...custoMesPorOffice.keys()]
    const { data: offices } = officeIds.length
      ? await admin
          .from('offices')
          .select('id, nome, owner_id')
          .in('id', officeIds)
      : { data: [] as Array<{ id: string; nome: string | null; owner_id: string | null }> }

    const ownerIds = (offices || [])
      .map((o) => o.owner_id)
      .filter((id): id is string => Boolean(id))

    const { data: owners } = ownerIds.length
      ? await admin.from('lawyers').select('id, name, email, plan').in('id', ownerIds)
      : {
          data: [] as Array<{
            id: string
            name: string | null
            email: string | null
            plan: string | null
          }>,
        }

    const ownerMap = new Map((owners || []).map((l) => [l.id, l]))

    type AlertaItem = {
      tipo: 'plano_mensal' | 'dia_2x_media'
      referencia: string
      office_id?: string | null
      lawyer_id?: string | null
      detalhe: Json
      assunto: string
      corpo: string
    }

    const candidatos: AlertaItem[] = []

    for (const o of offices || []) {
      const owner = o.owner_id ? ownerMap.get(o.owner_id) : null
      const plan = normalizarPlano(owner?.plan)
      const max = custoMaxPrevistoPlano(plan)
      const gasto = custoMesPorOffice.get(o.id) || 0
      if (max <= 0 || gasto < max) continue

      const nomePlano =
        LIMITES_POR_PLANO[plan as keyof typeof LIMITES_POR_PLANO]?.nome || plan

      candidatos.push({
        tipo: 'plano_mensal',
        referencia: `plano:${o.id}:${mes}`,
        office_id: o.id,
        lawyer_id: o.owner_id,
        detalhe: {
          office_nome: o.nome,
          plan,
          gasto_mes_brl: Math.round(gasto * 100) / 100,
          custo_max_brl: max,
        },
        assunto: `[Marple] Custo IA acima do previsto — ${o.nome || o.id}`,
        corpo: `O escritório <strong>${escapeHtml(String(o.nome || o.id))}</strong> (plano ${escapeHtml(nomePlano)}) gastou <strong>R$ ${gasto.toFixed(2)}</strong> em IA neste mês, acima do teto previsto de <strong>R$ ${max.toFixed(2)}</strong>.`,
      })
    }

    // Sem office_id: alerta por usuário (autônomo)
    for (const [uid, gasto] of custoMesPorUser) {
      const jaCoberto = (offices || []).some((o) => o.owner_id === uid)
      if (jaCoberto) continue
      const { data: law } = await admin
        .from('lawyers')
        .select('id, name, email, plan, office_id')
        .eq('id', uid)
        .maybeSingle()
      if (!law || law.office_id) continue
      const plan = normalizarPlano(law.plan)
      const max = custoMaxPrevistoPlano(plan)
      if (max <= 0 || gasto < max) continue
      const nomePlano =
        LIMITES_POR_PLANO[plan as keyof typeof LIMITES_POR_PLANO]?.nome || plan
      candidatos.push({
        tipo: 'plano_mensal',
        referencia: `plano:user:${uid}:${mes}`,
        lawyer_id: uid,
        detalhe: {
          nome: law.name,
          plan,
          gasto_mes_brl: Math.round(gasto * 100) / 100,
          custo_max_brl: max,
        },
        assunto: `[Marple] Custo IA acima do previsto — ${law.name || uid}`,
        corpo: `O usuário <strong>${escapeHtml(String(law.name || law.email || uid))}</strong> (plano ${escapeHtml(nomePlano)}) gastou <strong>R$ ${gasto.toFixed(2)}</strong> em IA neste mês, acima do teto previsto de <strong>R$ ${max.toFixed(2)}</strong>.`,
      })
    }

    // --- (b) gasto do dia vs 2× média dos 7 dias anteriores ---
    const porDia = new Map<string, number>()
    for (const r of lista) {
      const dia = ymd(new Date(r.created_at))
      porDia.set(dia, (porDia.get(dia) || 0) + (Number(r.custo_brl) || 0))
    }

    const gastoHoje = porDia.get(hojeStr) || 0
    const diasAnteriores: number[] = []
    for (let i = 1; i <= 7; i++) {
      const d = new Date(agora.getTime() - i * 24 * 60 * 60 * 1000)
      diasAnteriores.push(porDia.get(ymd(d)) || 0)
    }
    const media7 =
      diasAnteriores.reduce((a, b) => a + b, 0) / Math.max(diasAnteriores.length, 1)

    if (media7 > 0 && gastoHoje > media7 * 2) {
      candidatos.push({
        tipo: 'dia_2x_media',
        referencia: `dia2x:${hojeStr}`,
        detalhe: {
          gasto_dia_brl: Math.round(gastoHoje * 100) / 100,
          media_7d_brl: Math.round(media7 * 100) / 100,
        },
        assunto: `[Marple] Gasto de IA do dia 2× acima da média`,
        corpo: `O gasto total de IA de hoje (<strong>R$ ${gastoHoje.toFixed(2)}</strong>) está acima de 2× a média dos últimos 7 dias (<strong>R$ ${media7.toFixed(2)}</strong>).`,
      })
    }

    const enviados: string[] = []
    const pulados: string[] = []
    const to = adminEmail()
    const key = process.env.RESEND_API_KEY

    for (const c of candidatos) {
      if (dry) {
        enviados.push(c.referencia)
        continue
      }

      const { error: insErr } = await admin.from('ia_custo_alertas').insert({
        tipo: c.tipo,
        office_id: c.office_id || null,
        lawyer_id: c.lawyer_id || null,
        referencia: c.referencia,
        detalhe: c.detalhe,
      })

      if (insErr) {
        // unique violation = já alertado
        if (/unique|duplicate|ia_custo_alertas_uniq/i.test(insErr.message)) {
          pulados.push(c.referencia)
          continue
        }
        console.error('[cron/alerta-custo-ia] insert', insErr.message)
        continue
      }

      if (to && key) {
        try {
          const resend = new Resend(key)
          const { error: sendErr } = await resend.emails.send({
            from: resendFromEmail(),
            to,
            replyTo: RESEND_REPLY_TO,
            subject: c.assunto,
            html: `<p>${c.corpo}</p><p><a href="${process.env.NEXT_PUBLIC_APP_URL || 'https://marple.com.br'}/admin">Abrir admin</a></p>`,
          })
          if (sendErr) logResendError('cron/alerta-custo-ia', sendErr)
        } catch (e) {
          logResendError('cron/alerta-custo-ia', e)
        }
      }

      enviados.push(c.referencia)
    }

    return Response.json({
      ok: true,
      dry,
      candidatos: candidatos.length,
      enviados: enviados.length,
      pulados: pulados.length,
      refs_enviados: enviados,
      refs_pulados: pulados,
      gasto_hoje_brl: Math.round(gastoHoje * 100) / 100,
      media_7d_brl: Math.round(media7 * 100) / 100,
    })
  } catch (e: unknown) {
    const err = normalizeAdminSupabaseError(e)
    console.error('[cron/alerta-custo-ia]', err.message)
    return Response.json({ error: err.message }, { status: 500 })
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
