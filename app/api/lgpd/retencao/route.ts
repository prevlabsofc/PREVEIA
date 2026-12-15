/**
 * GET/PATCH /api/lgpd/retencao — retenção de anexos do escritório (dono).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import { asRows } from '@/lib/supabase/as-db-patch'
import { RETENCAO_MESES_PADRAO } from '@/lib/lgpd/constantes'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type OfficeRetencao = {
  id: string
  nome: string | null
  owner_id: string | null
  retencao_anexos_meses: number | null
}

async function officeDoDono(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<{ office: OfficeRetencao | null; migrationPendente: boolean }> {
  const { data, error } = await supabase
    .from('offices')
    .select('id, nome, owner_id, retencao_anexos_meses')
    .eq('owner_id', userId)
    .limit(1)
    .maybeSingle()

  if (error) {
    if (/retencao_anexos_meses|does not exist|schema cache/i.test(error.message)) {
      const { data: fallback } = await supabase
        .from('offices')
        .select('id, nome, owner_id')
        .eq('owner_id', userId)
        .limit(1)
        .maybeSingle()
      if (!fallback) return { office: null, migrationPendente: true }
      const base = asRows<{
        id: string
        nome: string | null
        owner_id: string | null
      }>(fallback)
      return {
        office: { ...base, retencao_anexos_meses: RETENCAO_MESES_PADRAO },
        migrationPendente: true,
      }
    }
    throw error
  }

  return {
    office: data ? asRows<OfficeRetencao>(data) : null,
    migrationPendente: false,
  }
}

export async function GET(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  try {
    const { office, migrationPendente } = await officeDoDono(
      sessao.supabase,
      sessao.user.id,
    )
    if (!office) {
      return Response.json({
        ok: true,
        isOwner: false,
        meses: RETENCAO_MESES_PADRAO,
        migrationPendente,
      })
    }

    return Response.json({
      ok: true,
      isOwner: true,
      officeId: office.id,
      officeNome: office.nome,
      meses: office.retencao_anexos_meses ?? RETENCAO_MESES_PADRAO,
      migrationPendente,
    })
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : 'erro' },
      { status: 500 },
    )
  }
}

export async function PATCH(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  const body = (await req.json().catch(() => ({}))) as { meses?: number }
  const meses = Number(body.meses)
  if (!Number.isFinite(meses) || meses < 1 || meses > 120) {
    return Response.json(
      { error: 'Informe retenção entre 1 e 120 meses.' },
      { status: 400 },
    )
  }

  try {
    const { office, migrationPendente } = await officeDoDono(
      sessao.supabase,
      sessao.user.id,
    )
    if (!office) {
      return Response.json(
        { error: 'Apenas o sócio fundador do escritório pode alterar a retenção.' },
        { status: 403 },
      )
    }
    if (migrationPendente) {
      return Response.json(
        {
          ok: false,
          migrationPendente: true,
          error: 'Aplique a migration 20261222_U_lgpd no Supabase.',
        },
        { status: 503 },
      )
    }

    const { error } = await sessao.supabase
      .from('offices')
      .update({ retencao_anexos_meses: Math.round(meses) })
      .eq('id', office.id)
      .eq('owner_id', sessao.user.id)

    if (error) {
      return Response.json({ error: error.message }, { status: 500 })
    }

    return Response.json({ ok: true, meses: Math.round(meses) })
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : 'erro' },
      { status: 500 },
    )
  }
}
