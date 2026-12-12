/**
 * POST /api/cnis/salvar
 * Persiste revisão do advogado (vínculos/remunerações/indicadores).
 */

import { rateLimit } from '@/lib/rateLimit'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { resumoCalculosCnis } from '@/lib/cnis'
import type {
  CnisIndicadorExtraido,
  CnisRemuneracaoExtraida,
  CnisVinculoExtraido,
} from '@/lib/cnis'
import { ipDaRequisicao } from '@/lib/planos/anti-abuso'
import type { Json } from '@/lib/supabase/database.types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function asVinculos(v: unknown): CnisVinculoExtraido[] {
  if (!Array.isArray(v)) return []
  return v.filter((x): x is CnisVinculoExtraido => Boolean(x && typeof x === 'object'))
}

function asRem(v: unknown): CnisRemuneracaoExtraida[] {
  if (!Array.isArray(v)) return []
  return v.filter((x): x is CnisRemuneracaoExtraida => Boolean(x && typeof x === 'object'))
}

function asInd(v: unknown): CnisIndicadorExtraido[] {
  if (!Array.isArray(v)) return []
  return v.filter((x): x is CnisIndicadorExtraido => Boolean(x && typeof x === 'object'))
}

export async function POST(req: Request) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) {
      return Response.json({ error: 'unauthorized' }, { status: 401 })
    }

    const ip = ipDaRequisicao(req)
    if (!rateLimit(ip, 30, 60000)) {
      return Response.json({ error: 'rate_limit' }, { status: 429 })
    }

    const officeId = contexto.acesso.officeId
    if (!officeId) {
      return Response.json({ error: 'sem_escritorio' }, { status: 400 })
    }

    const body = (await req.json()) as Record<string, unknown>
    const extracaoId = String(body.extracaoId || '').trim()
    if (!extracaoId) {
      return Response.json({ error: 'extracaoId obrigatório' }, { status: 400 })
    }

    const vinculos = asVinculos(body.vinculos)
    const remuneracoes = asRem(body.remuneracoes)
    const indicadores = asInd(body.indicadores)
    const der = body.der ? String(body.der) : new Date().toISOString().slice(0, 10)
    const carenciaExigida =
      typeof body.carenciaExigidaMeses === 'number'
        ? body.carenciaExigidaMeses
        : 180

    const calc = resumoCalculosCnis({
      vinculos,
      remuneracoes,
      der,
      carenciaExigidaMeses: carenciaExigida,
    })

    const { error } = await contexto.sessao.supabase
      .from('cnis_extracoes')
      .update({
        vinculos: vinculos as unknown as Json,
        remuneracoes: remuneracoes as unknown as Json,
        indicadores: indicadores as unknown as Json,
        calculos_resumo: {
          tempo: calc.tempo,
          carenciaPorVinculos: calc.carenciaPorVinculos,
          carenciaPorCompetencias: calc.carenciaPorCompetencias,
          competencias: calc.competencias,
        } as unknown as Json,
        status: 'revisado',
        revisado_em: new Date().toISOString(),
      })
      .eq('id', extracaoId)
      .eq('office_id', officeId)

    if (error) {
      return Response.json({ error: error.message }, { status: 400 })
    }

    return Response.json({ ok: true, calculos: calc })
  } catch (e) {
    console.error('[cnis/salvar]', e)
    return Response.json({ error: 'falha_ao_salvar' }, { status: 500 })
  }
}
