/**
 * Persistência da fila de correção de modelos.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type {
  NovaSugestaoCorrecao,
  StatusCorrecaoModelo,
  SugestaoCorrecaoModelo,
} from './tipos'

function mapRow(row: Record<string, unknown>): SugestaoCorrecaoModelo {
  return {
    id: String(row.id),
    escopo: (row.escopo as SugestaoCorrecaoModelo['escopo']) || 'escritorio',
    modelo_tipo: (row.modelo_tipo as SugestaoCorrecaoModelo['modelo_tipo']) || 'modelo_pessoal',
    modelo_ref: String(row.modelo_ref || ''),
    modelo_nome: String(row.modelo_nome || ''),
    modelo_pessoal_id: row.modelo_pessoal_id ? String(row.modelo_pessoal_id) : null,
    lawyer_template_id: row.lawyer_template_id ? String(row.lawyer_template_id) : null,
    padrao_id: row.padrao_id ? String(row.padrao_id) : null,
    office_id: row.office_id ? String(row.office_id) : null,
    trecho_atual: String(row.trecho_atual || ''),
    trecho_sugerido: String(row.trecho_sugerido || ''),
    motivo: String(row.motivo || ''),
    fonte_id: row.fonte_id ? String(row.fonte_id) : null,
    fonte_citacao: row.fonte_citacao ? String(row.fonte_citacao) : null,
    fonte_descricao: row.fonte_descricao ? String(row.fonte_descricao) : null,
    origem: (row.origem as SugestaoCorrecaoModelo['origem']) || 'revisao',
    origem_ref: row.origem_ref ? String(row.origem_ref) : null,
    status: (row.status as StatusCorrecaoModelo) || 'pendente',
    decidido_por: row.decidido_por ? String(row.decidido_por) : null,
    decidido_em: row.decidido_em ? String(row.decidido_em) : null,
    motivo_rejeicao: row.motivo_rejeicao ? String(row.motivo_rejeicao) : null,
    versao_aplicada: row.versao_aplicada != null ? Number(row.versao_aplicada) : null,
    mudanca_resumo: row.mudanca_resumo ? String(row.mudanca_resumo) : null,
    revisado_em: row.revisado_em ? String(row.revisado_em) : null,
    created_by: row.created_by ? String(row.created_by) : null,
    created_at: String(row.created_at || ''),
    updated_at: String(row.updated_at || row.created_at || ''),
  }
}

export async function enfileirarSugestao(
  supabase: SupabaseClient,
  nova: NovaSugestaoCorrecao,
): Promise<{ data: SugestaoCorrecaoModelo | null; error: string | null; duplicada?: boolean }> {
  const payload = {
    escopo: nova.escopo,
    modelo_tipo: nova.modelo_tipo,
    modelo_ref: nova.modelo_ref,
    modelo_nome: (nova.modelo_nome || '').slice(0, 200),
    modelo_pessoal_id: nova.modelo_pessoal_id || null,
    lawyer_template_id: nova.lawyer_template_id || null,
    padrao_id: nova.padrao_id || null,
    office_id: nova.office_id || null,
    trecho_atual: nova.trecho_atual.slice(0, 4000),
    trecho_sugerido: nova.trecho_sugerido.slice(0, 4000),
    motivo: nova.motivo.slice(0, 1000),
    fonte_id: nova.fonte_id || null,
    fonte_citacao: (nova.fonte_citacao || '').slice(0, 400) || null,
    fonte_descricao: (nova.fonte_descricao || '').slice(0, 800) || null,
    origem: nova.origem,
    origem_ref: nova.origem_ref || null,
    status: 'pendente' as const,
    created_by: nova.created_by || null,
    updated_at: new Date().toISOString(),
  }

  const { data, error } = await supabase
    .from('modelos_correcao_fila')
    .insert(payload)
    .select('*')
    .maybeSingle()

  if (error) {
    // unique parcial → já existe pendente equivalente
    if (/duplicate|unique|modelos_correcao_fila_pendente/i.test(error.message)) {
      return { data: null, error: null, duplicada: true }
    }
    return { data: null, error: error.message }
  }

  if (!data) return { data: null, error: 'Falha ao enfileirar' }
  return { data: mapRow(data as Record<string, unknown>), error: null }
}

export async function listarFilaCorrecao(
  supabase: SupabaseClient,
  opts: {
    escopo?: 'marple' | 'escritorio' | 'todos'
    officeId?: string | null
    status?: StatusCorrecaoModelo | 'todos'
    limite?: number
  } = {},
): Promise<{ data: SugestaoCorrecaoModelo[]; error: string | null }> {
  let q = supabase
    .from('modelos_correcao_fila')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(Math.min(200, Math.max(1, opts.limite || 50)))

  if (opts.escopo && opts.escopo !== 'todos') {
    q = q.eq('escopo', opts.escopo)
  }
  if (opts.officeId) {
    q = q.eq('office_id', opts.officeId)
  }
  if (opts.status && opts.status !== 'todos') {
    q = q.eq('status', opts.status)
  }

  const { data, error } = await q
  if (error) return { data: [], error: error.message }
  return {
    data: ((data as Record<string, unknown>[]) || []).map(mapRow),
    error: null,
  }
}

export async function obterSugestao(
  supabase: SupabaseClient,
  id: string,
): Promise<{ data: SugestaoCorrecaoModelo | null; error: string | null }> {
  const { data, error } = await supabase
    .from('modelos_correcao_fila')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (error) return { data: null, error: error.message }
  if (!data) return { data: null, error: 'Sugestão não encontrada' }
  return { data: mapRow(data as Record<string, unknown>), error: null }
}

export async function atualizarStatusSugestao(
  supabase: SupabaseClient,
  opts: {
    id: string
    status: 'aprovada' | 'rejeitada'
    decididoPor: string
    motivoRejeicao?: string | null
    versaoAplicada?: number | null
    mudancaResumo?: string | null
    revisadoEm?: string | null
  },
): Promise<{ data: SugestaoCorrecaoModelo | null; error: string | null }> {
  const agora = new Date().toISOString()
  const patch: Record<string, unknown> = {
    status: opts.status,
    decidido_por: opts.decididoPor,
    decidido_em: agora,
    updated_at: agora,
  }
  if (opts.status === 'rejeitada') {
    patch.motivo_rejeicao = (opts.motivoRejeicao || '').slice(0, 1000) || null
  }
  if (opts.status === 'aprovada') {
    patch.versao_aplicada = opts.versaoAplicada ?? null
    patch.mudanca_resumo = opts.mudancaResumo || null
    patch.revisado_em = opts.revisadoEm || agora
  }

  const { data, error } = await supabase
    .from('modelos_correcao_fila')
    .update(patch)
    .eq('id', opts.id)
    .eq('status', 'pendente')
    .select('*')
    .maybeSingle()

  if (error) return { data: null, error: error.message }
  if (!data) return { data: null, error: 'Sugestão não está pendente ou não encontrada' }
  return { data: mapRow(data as Record<string, unknown>), error: null }
}
