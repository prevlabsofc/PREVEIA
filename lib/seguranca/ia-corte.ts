/**
 * Corte automático de custo de IA (SEC-2).
 * - Escopo office: gasto do dia > X × (custoMaxPlano / 30)
 * - Global: gasto do dia > IA_CORTE_GLOBAL_DIA_BRL
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Json } from '@/lib/supabase/database.types'
import { custoMaxPrevistoPlano } from '@/lib/ia/modelos'
import { normalizarPlano } from '@/lib/planos/limites'
import {
  IA_CORTE_GLOBAL_DIA_BRL,
  IA_CORTE_MULTIPLO_MEDIA_PLANO,
  IA_MAX_ANEXOS,
  IA_MAX_CHARS_ENTRADA,
  IA_MAX_TOKENS_ENTRADA,
} from '@/lib/seguranca/constantes'
import { registrarSegurancaEvento } from '@/lib/seguranca/eventos'
import { tryCreateAdminClient } from '@/lib/supabase/admin'

type AdminClient = SupabaseClient<Database>

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10)
}

export async function iaEstaPausada(opts: {
  officeId?: string | null
}): Promise<{ pausada: boolean; motivo?: string; escopo?: string }> {
  const admin = tryCreateAdminClient()
  if (!admin) return { pausada: false }

  const { data: global } = await admin
    .from('ia_pausa')
    .select('motivo')
    .eq('escopo', 'global')
    .eq('ativo', true)
    .maybeSingle()

  if (global) {
    return { pausada: true, motivo: String(global.motivo), escopo: 'global' }
  }

  if (opts.officeId) {
    const { data: office } = await admin
      .from('ia_pausa')
      .select('motivo')
      .eq('escopo', 'office')
      .eq('office_id', opts.officeId)
      .eq('ativo', true)
      .maybeSingle()
    if (office) {
      return { pausada: true, motivo: String(office.motivo), escopo: 'office' }
    }
  }

  return { pausada: false }
}

async function upsertPausa(
  admin: AdminClient,
  opts: {
    escopo: 'global' | 'office'
    officeId?: string | null
    motivo: string
  },
): Promise<boolean> {
  // Desativa pausas anteriores do mesmo escopo
  if (opts.escopo === 'global') {
    await admin
      .from('ia_pausa')
      .update({ ativo: false, updated_at: new Date().toISOString() })
      .eq('escopo', 'global')
      .eq('ativo', true)
  } else if (opts.officeId) {
    await admin
      .from('ia_pausa')
      .update({ ativo: false, updated_at: new Date().toISOString() })
      .eq('escopo', 'office')
      .eq('office_id', opts.officeId)
      .eq('ativo', true)
  }

  const { error } = await admin.from('ia_pausa').insert({
    escopo: opts.escopo,
    office_id: opts.escopo === 'office' ? opts.officeId || null : null,
    motivo: opts.motivo,
    ativo: true,
  })
  return !error
}

export type ResultadoCorteIa = {
  pausasOffice: number
  pausaGlobal: boolean
  gastoGlobalHoje: number
}

/**
 * Avalia gastos do dia e aplica pausas. Chamado pelo cron de alerta.
 */
export async function aplicarCortesCustoIa(
  admin: AdminClient,
  opts?: { dry?: boolean },
): Promise<ResultadoCorteIa> {
  const dry = Boolean(opts?.dry)
  const agora = new Date()
  const inicioDia = new Date(
    Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate()),
  )

  const { data: rows } = await admin
    .from('ia_usage')
    .select('office_id, user_id, custo_brl, created_at')
    .gte('created_at', inicioDia.toISOString())
    .limit(50000)

  const lista = rows || []
  const gastoPorOffice = new Map<string, number>()
  let gastoGlobal = 0

  for (const r of lista) {
    const c = Number(r.custo_brl) || 0
    gastoGlobal += c
    if (r.office_id) {
      gastoPorOffice.set(r.office_id, (gastoPorOffice.get(r.office_id) || 0) + c)
    }
  }

  let pausasOffice = 0
  let pausaGlobal = false

  // Global
  if (gastoGlobal > IA_CORTE_GLOBAL_DIA_BRL) {
    const motivo = `Corte global: gasto do dia R$ ${gastoGlobal.toFixed(2)} > teto R$ ${IA_CORTE_GLOBAL_DIA_BRL}`
    if (!dry) {
      const ok = await upsertPausa(admin, { escopo: 'global', motivo })
      if (ok) {
        pausaGlobal = true
        await admin.from('ia_custo_alertas').insert({
          tipo: 'corte_global_dia',
          referencia: `corte-global:${ymd(agora)}`,
          detalhe: {
            gasto_dia_brl: Math.round(gastoGlobal * 100) / 100,
            teto_brl: IA_CORTE_GLOBAL_DIA_BRL,
          } as Json,
        })
        void registrarSegurancaEvento({
          tipo: 'ia_pausa',
          severidade: 'critico',
          detalhe: { escopo: 'global', motivo },
        })
      }
    } else {
      pausaGlobal = true
    }
  }

  // Por escritório
  const officeIds = [...gastoPorOffice.keys()]
  if (officeIds.length) {
    const { data: offices } = await admin
      .from('offices')
      .select('id, nome, owner_id')
      .in('id', officeIds)

    const ownerIds = (offices || [])
      .map((o) => o.owner_id)
      .filter((id): id is string => Boolean(id))

    const { data: owners } = ownerIds.length
      ? await admin.from('lawyers').select('id, plan').in('id', ownerIds)
      : { data: [] as Array<{ id: string; plan: string | null }> }

    const ownerPlan = new Map((owners || []).map((l) => [l.id, l.plan]))

    for (const o of offices || []) {
      const gasto = gastoPorOffice.get(o.id) || 0
      const plan = normalizarPlano(
        o.owner_id ? ownerPlan.get(o.owner_id) : 'trial',
      )
      const maxMes = custoMaxPrevistoPlano(plan)
      const mediaDia = maxMes > 0 ? maxMes / 30 : 0
      const teto = mediaDia * IA_CORTE_MULTIPLO_MEDIA_PLANO
      if (teto <= 0 || gasto <= teto) continue

      const motivo = `Corte office: gasto dia R$ ${gasto.toFixed(2)} > ${IA_CORTE_MULTIPLO_MEDIA_PLANO}× média plano (R$ ${teto.toFixed(2)})`
      if (!dry) {
        const ok = await upsertPausa(admin, {
          escopo: 'office',
          officeId: o.id,
          motivo,
        })
        if (ok) {
          pausasOffice++
          await admin.from('ia_custo_alertas').insert({
            tipo: 'corte_office_dia',
            office_id: o.id,
            lawyer_id: o.owner_id,
            referencia: `corte-office:${o.id}:${ymd(agora)}`,
            detalhe: {
              office_nome: o.nome,
              gasto_dia_brl: Math.round(gasto * 100) / 100,
              teto_brl: Math.round(teto * 100) / 100,
              plan,
            } as Json,
          })
          void registrarSegurancaEvento({
            tipo: 'ia_pausa',
            severidade: 'alto',
            officeId: o.id,
            detalhe: { escopo: 'office', motivo },
          })
        }
      } else {
        pausasOffice++
      }
    }
  }

  return {
    pausasOffice,
    pausaGlobal,
    gastoGlobalHoje: Math.round(gastoGlobal * 100) / 100,
  }
}

/** Limite de tamanho de entrada por requisição de IA. */
export function validarEntradaIa(opts: {
  texto?: string | null
  anexosCount?: number
  tokensEstimados?: number | null
}): { ok: true } | { ok: false; codigo: string; message: string } {
  const texto = opts.texto || ''
  if (texto.length > IA_MAX_CHARS_ENTRADA) {
    return {
      ok: false,
      codigo: 'entrada_grande',
      message: `Texto de entrada grande demais (máx. ${IA_MAX_CHARS_ENTRADA.toLocaleString('pt-BR')} caracteres). Reduza o conteúdo e tente de novo.`,
    }
  }
  if ((opts.anexosCount || 0) > IA_MAX_ANEXOS) {
    return {
      ok: false,
      codigo: 'muitos_anexos',
      message: `Máximo de ${IA_MAX_ANEXOS} anexos por requisição.`,
    }
  }
  if (
    opts.tokensEstimados != null &&
    opts.tokensEstimados > IA_MAX_TOKENS_ENTRADA
  ) {
    return {
      ok: false,
      codigo: 'tokens_entrada',
      message: 'Entrada excede o limite de tokens por requisição.',
    }
  }
  return { ok: true }
}

/** Estimativa grosseira: ~4 chars / token. */
export function estimarTokens(texto: string): number {
  return Math.ceil(String(texto || '').length / 4)
}
