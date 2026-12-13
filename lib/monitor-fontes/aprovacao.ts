/**
 * Aprovação/rejeição de itens do monitor.
 * Auditoria obrigatória: aprovado_por, aprovado_em, comentario.
 * Autorização: somente admin_conteudo (super admin só no fallback).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { chaveIdentificador } from '@/lib/base-juridica/normalizar'
import { executarVarreduraModelos } from '@/lib/modelos-correcao/varredura'
import { resolverAuthMonitor } from './auth'
import { rowMonitorItem } from './mappers'
import { aplicarValorOficial } from './valores'
import type { MonitorItem } from './tipos'

type Client = SupabaseClient<Database>

function tipoBaseDeCategoria(
  categoria: string,
): 'portaria' | 'instrucao_normativa' | 'tema' | 'sumula' | 'lei' | 'valor' {
  if (categoria === 'valor') return 'valor'
  if (categoria === 'jurisprudencia') return 'tema'
  return 'portaria'
}

export async function aprovarItemMonitor(
  client: Client,
  opts: {
    itemId: string
    userId: string
    comentario?: string | null
  },
): Promise<{ ok: boolean; error?: string; item?: MonitorItem; varredura?: unknown }> {
  const auth = await resolverAuthMonitor(client, opts.userId)
  if (!auth.podeAprovar) {
    return {
      ok: false,
      error: auth.somenteLeitura
        ? 'Super admin em modo leitura — aprovação só por admin_conteudo'
        : 'Sem permissão para aprovar',
    }
  }

  const { data: raw, error } = await client
    .from('monitor_itens')
    .select('*')
    .eq('id', opts.itemId)
    .maybeSingle()

  if (error) return { ok: false, error: error.message }
  if (!raw) return { ok: false, error: 'Item não encontrado' }

  const item = rowMonitorItem(raw as Record<string, unknown>)
  if (item.status !== 'pendente' && item.status !== 'agendado') {
    return { ok: false, error: `Item não está pendente (status=${item.status})` }
  }

  const agora = new Date().toISOString()
  const comentario = (opts.comentario || '').trim().slice(0, 2000) || null

  // Auditoria
  const { data: updated, error: upErr } = await client
    .from('monitor_itens')
    .update({
      status: 'aprovado',
      aprovado_por: opts.userId,
      aprovado_em: agora,
      comentario,
      updated_at: agora,
    })
    .eq('id', opts.itemId)
    .select('*')
    .maybeSingle()

  if (upErr) return { ok: false, error: upErr.message }

  let baseId = item.base_juridica_item_id

  if (item.categoria === 'valor' && item.valor_chave && item.valor_numero != null) {
    await aplicarValorOficial(client, {
      chave: item.valor_chave,
      valor: item.valor_numero,
      vigenciaInicio:
        item.vigencia_inicio || new Date().toISOString().slice(0, 10),
      fonteUrl: item.fonte_url,
      trecho: item.trecho,
      aplicadoPor: opts.userId,
      monitorItemId: item.id,
      forcarSemChecagem: true,
    })
  } else {
    // Entra/atualiza base jurídica como vigente
    const identificador =
      item.titulo.slice(0, 200) ||
      `monitor:${item.id}`
    const identificador_norm = chaveIdentificador(identificador)
    const ementa = [item.resumo, item.o_que_mudou].filter(Boolean).join('\n').slice(0, 4000)

    if (baseId) {
      await client
        .from('base_juridica_itens')
        .update({
          status: 'vigente',
          ementa,
          fonte_url: item.fonte_url,
          vigencia_inicio: item.vigencia_inicio,
          revisado_em: agora,
          revisado_por: opts.userId,
          observacoes: comentario,
          updated_at: agora,
        })
        .eq('id', baseId)
    } else {
      const { data: bj } = await client
        .from('base_juridica_itens')
        .upsert(
          {
            tipo: tipoBaseDeCategoria(item.categoria),
            identificador,
            identificador_norm,
            ementa,
            fonte_url: item.fonte_url,
            vigencia_inicio: item.vigencia_inicio,
            status: 'vigente',
            revisado_em: agora,
            revisado_por: opts.userId,
            observacoes: [
              `Trecho fonte: ${item.trecho.slice(0, 500)}`,
              comentario ? `Comentário aprovação: ${comentario}` : '',
            ]
              .filter(Boolean)
              .join('\n'),
          },
          { onConflict: 'identificador_norm' },
        )
        .select('id')
        .maybeSingle()

      baseId = bj?.id ? String(bj.id) : null
      if (baseId) {
        await client
          .from('monitor_itens')
          .update({ base_juridica_item_id: baseId })
          .eq('id', item.id)
      }
    }
  }

  // Dispara varredura → fila de correção
  let varredura: unknown
  try {
    varredura = await executarVarreduraModelos(client, { limitePorTipo: 40 })
  } catch (e) {
    varredura = {
      ok: false,
      erro: e instanceof Error ? e.message : 'erro varredura',
    }
  }

  return {
    ok: true,
    item: updated
      ? rowMonitorItem(updated as Record<string, unknown>)
      : item,
    varredura,
  }
}

export async function rejeitarItemMonitor(
  client: Client,
  opts: {
    itemId: string
    userId: string
    comentario?: string | null
  },
): Promise<{ ok: boolean; error?: string; item?: MonitorItem }> {
  const auth = await resolverAuthMonitor(client, opts.userId)
  if (!auth.podeAprovar) {
    return {
      ok: false,
      error: auth.somenteLeitura
        ? 'Super admin em modo leitura — rejeição só por admin_conteudo'
        : 'Sem permissão para rejeitar',
    }
  }

  const agora = new Date().toISOString()
  const comentario = (opts.comentario || '').trim().slice(0, 2000) || null

  const { data, error } = await client
    .from('monitor_itens')
    .update({
      status: 'rejeitado',
      rejeitado_por: opts.userId,
      rejeitado_em: agora,
      comentario,
      // auditoria espelhada também em aprovado_* vazio; mantém quem decidiu
      aprovado_por: null,
      aprovado_em: null,
      updated_at: agora,
    })
    .eq('id', opts.itemId)
    .eq('status', 'pendente')
    .select('*')
    .maybeSingle()

  if (error) return { ok: false, error: error.message }
  if (!data) return { ok: false, error: 'Item não está pendente' }

  // Se havia base jurídica pendente, marca rascunho/revogado leve
  const item = rowMonitorItem(data as Record<string, unknown>)
  if (item.base_juridica_item_id) {
    await client
      .from('base_juridica_itens')
      .update({
        status: 'rascunho',
        observacoes: `Rejeitado no monitor: ${comentario || 'sem comentário'}`,
        updated_at: agora,
      })
      .eq('id', item.base_juridica_item_id)
      .eq('status', 'pendente')
  }

  return { ok: true, item }
}

export async function aprovarTodosPendentes(
  client: Client,
  opts: { userId: string; comentario?: string | null; limite?: number },
): Promise<{ ok: boolean; aprovados: number; erros: string[] }> {
  const auth = await resolverAuthMonitor(client, opts.userId)
  if (!auth.podeAprovar) {
    return {
      ok: false,
      aprovados: 0,
      erros: [auth.somenteLeitura ? 'Modo leitura' : 'Sem permissão'],
    }
  }

  const { data } = await client
    .from('monitor_itens')
    .select('id')
    .eq('status', 'pendente')
    .order('created_at', { ascending: true })
    .limit(opts.limite ?? 50)

  let aprovados = 0
  const erros: string[] = []
  for (const row of data || []) {
    const res = await aprovarItemMonitor(client, {
      itemId: String(row.id),
      userId: opts.userId,
      comentario: opts.comentario || 'Aprovar todos',
    })
    if (res.ok) aprovados++
    else if (res.error) erros.push(res.error)
  }
  return { ok: erros.length === 0, aprovados, erros }
}
