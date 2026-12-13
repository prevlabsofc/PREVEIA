import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { rowFonte, rowMonitorItem, rowValorOficial } from './mappers'
import type { FonteMonitorada, MonitorItem, ValorOficial } from './tipos'

type Client = SupabaseClient<Database>

export async function listarFontes(
  client: Client,
): Promise<{ data: FonteMonitorada[]; error: string | null }> {
  const { data, error } = await client
    .from('fontes_monitoradas')
    .select('*')
    .order('categoria')
    .order('nome')
  if (error) return { data: [], error: error.message }
  return {
    data: (data || []).map((r) => rowFonte(r as Record<string, unknown>)),
    error: null,
  }
}

export async function alternarFonteAtiva(
  client: Client,
  id: string,
  ativo: boolean,
): Promise<{ ok: boolean; error: string | null }> {
  const { error } = await client
    .from('fontes_monitoradas')
    .update({ ativo, updated_at: new Date().toISOString() })
    .eq('id', id)
  return { ok: !error, error: error?.message || null }
}

export async function listarMonitorItens(
  client: Client,
  opts?: {
    status?: string | string[]
    nivel?: string
    categoria?: string
    limite?: number
  },
): Promise<{ data: MonitorItem[]; error: string | null }> {
  let q = client
    .from('monitor_itens')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(opts?.limite ?? 100)

  if (opts?.status) {
    const st = Array.isArray(opts.status) ? opts.status : [opts.status]
    q = q.in('status', st)
  }
  if (opts?.nivel) q = q.eq('nivel', opts.nivel)
  if (opts?.categoria) q = q.eq('categoria', opts.categoria)

  const { data, error } = await q
  if (error) return { data: [], error: error.message }
  return {
    data: (data || []).map((r) => rowMonitorItem(r as Record<string, unknown>)),
    error: null,
  }
}

export async function contadoresMonitor(client: Client): Promise<{
  pendentes: number
  aplicadosIa: number
  historico: number
  fontesComErro: number
}> {
  const [p, a, h, f] = await Promise.all([
    client
      .from('monitor_itens')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'pendente'),
    client
      .from('monitor_itens')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'aplicado_ia'),
    client
      .from('monitor_itens')
      .select('id', { count: 'exact', head: true })
      .in('status', ['aprovado', 'rejeitado', 'desfeito']),
    client
      .from('fontes_monitoradas')
      .select('id', { count: 'exact', head: true })
      .gte('erros_seguidos', 1)
      .eq('ativo', true),
  ])
  return {
    pendentes: p.count || 0,
    aplicadosIa: a.count || 0,
    historico: h.count || 0,
    fontesComErro: f.count || 0,
  }
}

export async function listarValoresAplicadosIa(
  client: Client,
): Promise<{ data: ValorOficial[]; error: string | null }> {
  const { data, error } = await client
    .from('valores_oficiais')
    .select('*')
    .eq('aplicado_por', 'ia')
    .in('status', ['vigente', 'agendado'])
    .order('aplicado_em', { ascending: false })
    .limit(50)
  if (error) return { data: [], error: error.message }
  return {
    data: (data || []).map((r) => rowValorOficial(r as Record<string, unknown>)),
    error: null,
  }
}
