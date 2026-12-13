/**
 * Controle de gasto diário do monitor + registro em ia_usage.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { registrarIaUsage, usageDeRespostaAnthropic } from '@/lib/ia/usage'
import { estimarCustoBrl, estimarCustoUsd } from '@/lib/ia/modelos'
import { ACAO_IA_MONITOR, MONITOR_LIMITE_GASTO_DIARIO_BRL } from './constantes'

type Client = SupabaseClient<Database>

function hojeIso(): string {
  return new Date().toISOString().slice(0, 10)
}

export async function obterGastoHoje(
  client: Client,
): Promise<{ custoBrl: number; custoUsd: number; chamadas: number }> {
  const { data } = await client
    .from('monitor_gasto_diario')
    .select('custo_brl, custo_usd, chamadas')
    .eq('dia', hojeIso())
    .maybeSingle()

  return {
    custoBrl: Number(data?.custo_brl || 0),
    custoUsd: Number(data?.custo_usd || 0),
    chamadas: Number(data?.chamadas || 0),
  }
}

export async function limiteDiarioAtingido(client: Client): Promise<{
  atingido: boolean
  custoBrl: number
  limite: number
}> {
  const g = await obterGastoHoje(client)
  return {
    atingido: g.custoBrl >= MONITOR_LIMITE_GASTO_DIARIO_BRL,
    custoBrl: g.custoBrl,
    limite: MONITOR_LIMITE_GASTO_DIARIO_BRL,
  }
}

export async function registrarGastoMonitor(
  client: Client,
  opts: {
    modelo: string
    usage?: {
      input_tokens?: number | null
      output_tokens?: number | null
      cache_creation_input_tokens?: number | null
      cache_read_input_tokens?: number | null
    } | null
    meta?: Record<string, unknown>
  },
): Promise<{ custoBrl: number }> {
  const u = usageDeRespostaAnthropic(opts.usage)
  const custoOpts = {
    modelo: opts.modelo,
    inputTokens: u.inputTokens,
    outputTokens: u.outputTokens,
    cacheCreationTokens: u.cacheCreationTokens,
    cacheReadTokens: u.cacheReadTokens,
  }
  const custoBrl = estimarCustoBrl(custoOpts)
  const custoUsd = estimarCustoUsd(custoOpts)

  await registrarIaUsage({
    userId: null,
    officeId: null,
    acao: ACAO_IA_MONITOR,
    modelo: opts.modelo,
    inputTokens: u.inputTokens,
    outputTokens: u.outputTokens,
    cacheCreationTokens: u.cacheCreationTokens,
    cacheReadTokens: u.cacheReadTokens,
    meta: { ...(opts.meta || {}), origem: 'monitor_fontes' },
  })

  const dia = hojeIso()
  const atual = await obterGastoHoje(client)
  await client.from('monitor_gasto_diario').upsert({
    dia,
    custo_brl: atual.custoBrl + custoBrl,
    custo_usd: atual.custoUsd + custoUsd,
    chamadas: atual.chamadas + 1,
    updated_at: new Date().toISOString(),
  })

  return { custoBrl }
}
