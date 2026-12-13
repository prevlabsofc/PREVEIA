/**
 * Leitura/aplicação/desfazer de valores_oficiais.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Json } from '@/lib/supabase/database.types'
import {
  checarAplicacaoAutomatica,
  limiteRpvDeSalarioMinimo,
  statusPorVigencia,
} from './checagem-valores'
import { rowValorOficial } from './mappers'
import type { ValorOficial, VersaoAnteriorValor } from './tipos'

type Client = SupabaseClient<Database>

export async function obterValorVigente(
  client: Client,
  chave: string,
  naData?: string,
): Promise<ValorOficial | null> {
  const dataRef = naData || new Date().toISOString().slice(0, 10)

  const { data, error } = await client
    .from('valores_oficiais')
    .select('*')
    .eq('chave', chave)
    .in('status', ['vigente', 'agendado'])
    .lte('vigencia_inicio', dataRef)
    .order('vigencia_inicio', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error || !data) {
    // Fallback: só vigente sem filtro de data
    const retry = await client
      .from('valores_oficiais')
      .select('*')
      .eq('chave', chave)
      .eq('status', 'vigente')
      .order('vigencia_inicio', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (retry.error || !retry.data) return null
    return rowValorOficial(retry.data as Record<string, unknown>)
  }

  return rowValorOficial(data as Record<string, unknown>)
}

export async function obterNumeroValor(
  client: Client,
  chave: string,
  naData?: string,
): Promise<number | null> {
  const v = await obterValorVigente(client, chave, naData)
  if (!v || !Number.isFinite(v.valor)) return null
  return v.valor
}

function snapshotVersao(v: ValorOficial): VersaoAnteriorValor {
  return {
    id: v.id,
    chave: v.chave,
    valor: v.valor,
    vigencia_inicio: v.vigencia_inicio,
    fonte_url: v.fonte_url,
    trecho: v.trecho,
    status: v.status,
    aplicado_em: v.aplicado_em,
    aplicado_por: v.aplicado_por,
  }
}

export type AplicarValorOpts = {
  chave: string
  valor: number
  vigenciaInicio: string
  fonteUrl: string
  trecho: string
  aplicadoPor: 'ia' | string
  monitorItemId?: string | null
  valorSegundaFonte?: number | null
  forcarSemChecagem?: boolean
  simulacao?: boolean
}

export type AplicarValorResult =
  | {
      ok: true
      automatico: boolean
      status: 'vigente' | 'agendado' | 'pendente_aprovacao'
      valor?: ValorOficial
      motivoChecagem?: string
    }
  | { ok: false; error: string }

/**
 * Aplica automaticamente se checagem OK; senão marca pendente_aprovacao.
 */
export async function aplicarValorOficial(
  client: Client,
  opts: AplicarValorOpts,
): Promise<AplicarValorResult> {
  if (opts.simulacao) {
    const checagem = checarAplicacaoAutomatica({
      chave: opts.chave,
      valorNovo: opts.valor,
      valorAnterior: null,
      fonteUrl: opts.fonteUrl,
      trecho: opts.trecho,
      valorSegundaFonte: opts.valorSegundaFonte,
    })
    const status = statusPorVigencia(opts.vigenciaInicio)
    return {
      ok: true,
      automatico: checagem.ok,
      status: checagem.ok ? status : 'pendente_aprovacao',
      motivoChecagem: checagem.ok ? undefined : checagem.motivo,
    }
  }

  const anterior = await obterValorVigente(client, opts.chave)
  const checagem = opts.forcarSemChecagem
    ? ({ ok: true } as const)
    : checarAplicacaoAutomatica({
        chave: opts.chave,
        valorNovo: opts.valor,
        valorAnterior: anterior?.valor ?? null,
        fonteUrl: opts.fonteUrl,
        trecho: opts.trecho,
        valorSegundaFonte: opts.valorSegundaFonte,
      })

  const statusAlvo = checagem.ok
    ? statusPorVigencia(opts.vigenciaInicio)
    : 'pendente_aprovacao'

  if (!checagem.ok) {
    const { data, error } = await client
      .from('valores_oficiais')
      .insert({
        chave: opts.chave,
        valor: opts.valor,
        vigencia_inicio: opts.vigenciaInicio,
        fonte_url: opts.fonteUrl,
        trecho: opts.trecho,
        status: 'pendente_aprovacao',
        aplicado_em: null,
        aplicado_por: opts.aplicadoPor,
        versao_anterior: anterior
          ? (snapshotVersao(anterior) as unknown as Json)
          : null,
        monitor_item_id: opts.monitorItemId || null,
      })
      .select('*')
      .maybeSingle()

    if (error) return { ok: false, error: error.message }
    return {
      ok: true,
      automatico: false,
      status: 'pendente_aprovacao',
      valor: data ? rowValorOficial(data as Record<string, unknown>) : undefined,
      motivoChecagem: checagem.motivo,
    }
  }

  // Desativa vigente anterior da mesma chave
  if (anterior && statusAlvo === 'vigente') {
    await client
      .from('valores_oficiais')
      .update({
        status: 'desfeito',
        updated_at: new Date().toISOString(),
      })
      .eq('id', anterior.id)
      .eq('status', 'vigente')
  }

  const agora = new Date().toISOString()
  const { data, error } = await client
    .from('valores_oficiais')
    .insert({
      chave: opts.chave,
      valor: opts.valor,
      vigencia_inicio: opts.vigenciaInicio,
      fonte_url: opts.fonteUrl,
      trecho: opts.trecho,
      status: statusAlvo,
      aplicado_em: agora,
      aplicado_por: opts.aplicadoPor,
      versao_anterior: anterior
        ? (snapshotVersao(anterior) as unknown as Json)
        : null,
      monitor_item_id: opts.monitorItemId || null,
    })
    .select('*')
    .maybeSingle()

  if (error) return { ok: false, error: error.message }

  const criado = data
    ? rowValorOficial(data as Record<string, unknown>)
    : undefined

  // Derivado: limite RPV = 60 SM
  if (opts.chave === 'salario_minimo' && criado && statusAlvo !== 'pendente_aprovacao') {
    await aplicarValorOficial(client, {
      chave: 'limite_rpv',
      valor: limiteRpvDeSalarioMinimo(opts.valor),
      vigenciaInicio: opts.vigenciaInicio,
      fonteUrl: opts.fonteUrl,
      trecho: `Derivado: 60 × salário mínimo (R$ ${opts.valor}). ${opts.trecho}`.slice(
        0,
        2000,
      ),
      aplicadoPor: opts.aplicadoPor,
      monitorItemId: opts.monitorItemId,
      forcarSemChecagem: true,
    })
  }

  return {
    ok: true,
    automatico: true,
    status: statusAlvo,
    valor: criado,
  }
}

/** Desfazer: restaura versao_anterior e marca atual como desfeito. */
export async function desfazerValorOficial(
  client: Client,
  valorId: string,
  desfeitoPor: string,
): Promise<{ ok: boolean; error: string | null; restaurado?: ValorOficial }> {
  const { data: atual, error } = await client
    .from('valores_oficiais')
    .select('*')
    .eq('id', valorId)
    .maybeSingle()

  if (error) return { ok: false, error: error.message }
  if (!atual) return { ok: false, error: 'Valor não encontrado' }

  const row = rowValorOficial(atual as Record<string, unknown>)
  const ant = row.versao_anterior as VersaoAnteriorValor | null

  const agora = new Date().toISOString()
  await client
    .from('valores_oficiais')
    .update({ status: 'desfeito', updated_at: agora })
    .eq('id', valorId)

  if (!ant || ant.valor == null) {
    return { ok: true, error: null }
  }

  // Garante que não fique outro vigente
  await client
    .from('valores_oficiais')
    .update({ status: 'desfeito', updated_at: agora })
    .eq('chave', row.chave)
    .eq('status', 'vigente')

  const { data: rest, error: err2 } = await client
    .from('valores_oficiais')
    .insert({
      chave: ant.chave || row.chave,
      valor: ant.valor,
      vigencia_inicio: ant.vigencia_inicio,
      fonte_url: ant.fonte_url,
      trecho: ant.trecho,
      status: 'vigente',
      aplicado_em: agora,
      aplicado_por: desfeitoPor,
      versao_anterior: snapshotVersao(row) as unknown as Json,
    })
    .select('*')
    .maybeSingle()

  if (err2) return { ok: false, error: err2.message }
  return {
    ok: true,
    error: null,
    restaurado: rest
      ? rowValorOficial(rest as Record<string, unknown>)
      : undefined,
  }
}

/** Ativa valores agendados cuja vigência chegou. */
export async function ativarAgendados(
  client: Client,
  hojeIso?: string,
): Promise<number> {
  const hoje = hojeIso || new Date().toISOString().slice(0, 10)
  const { data } = await client
    .from('valores_oficiais')
    .select('*')
    .eq('status', 'agendado')
    .lte('vigencia_inicio', hoje)
    .limit(50)

  let n = 0
  for (const raw of data || []) {
    const v = rowValorOficial(raw as Record<string, unknown>)
    await client
      .from('valores_oficiais')
      .update({ status: 'desfeito', updated_at: new Date().toISOString() })
      .eq('chave', v.chave)
      .eq('status', 'vigente')

    const { error } = await client
      .from('valores_oficiais')
      .update({
        status: 'vigente',
        aplicado_em: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', v.id)
      .eq('status', 'agendado')

    if (!error) n++
  }
  return n
}
