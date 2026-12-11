/**
 * Persistência de sessões/itens de revisão do modelo pessoal.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type {
  ItemRevisaoModelo,
  OrigemRevisaoModelo,
  ResultadoRevisaoModelo,
  RevisaoModeloResumo,
  StatusItemRevisaoModelo,
} from './revisao-tipos'
import { MSG_REVISAO_SEM_PROBLEMAS } from './revisao-tipos'

function mapItem(row: Record<string, unknown>): ItemRevisaoModelo {
  return {
    id: String(row.id),
    gravidade: (row.gravidade as ItemRevisaoModelo['gravidade']) || 'atencao',
    trecho: String(row.trecho || ''),
    problema: String(row.problema || ''),
    sugestao: String(row.sugestao || ''),
    motivo: String(row.motivo || ''),
    incerto: Boolean(row.incerto),
    status: (row.status as StatusItemRevisaoModelo) || 'pendente',
    aprovado_por: (row.aprovado_por as string) || null,
    aprovado_em: (row.aprovado_em as string) || null,
    versao_aplicada: row.versao_aplicada != null ? Number(row.versao_aplicada) : null,
    ordem: Number(row.ordem || 0),
  }
}

export async function persistirRevisaoModelo(
  supabase: SupabaseClient,
  opts: {
    lawyerId: string
    modeloId?: string | null
    origem: OrigemRevisaoModelo
    textoAnalisado: string
    resultado: ResultadoRevisaoModelo
  },
): Promise<{ revisaoId: string | null; itens: ItemRevisaoModelo[]; error: string | null }> {
  const { data: rev, error: errRev } = await supabase
    .from('modelos_pessoais_revisoes')
    .insert({
      modelo_id: opts.modeloId || null,
      lawyer_id: opts.lawyerId,
      status: 'aberta',
      texto_analisado: opts.textoAnalisado.slice(0, 80_000),
      itens_encontrados: opts.resultado.itens.length,
      mensagem_vazia: opts.resultado.semProblemas ? MSG_REVISAO_SEM_PROBLEMAS : null,
      origem: opts.origem,
    })
    .select('id')
    .single()

  if (errRev || !rev?.id) {
    // Tabela pode ainda não existir no projeto remoto — revisão em memória
    return {
      revisaoId: null,
      itens: opts.resultado.itens,
      error: errRev?.message || null,
    }
  }

  const revisaoId = String(rev.id)
  if (!opts.resultado.itens.length) {
    return { revisaoId, itens: [], error: null }
  }

  const rows = opts.resultado.itens.map((it, idx) => ({
    revisao_id: revisaoId,
    chave_local: it.id,
    gravidade: it.gravidade,
    trecho: it.trecho,
    problema: it.problema,
    sugestao: it.sugestao,
    motivo: it.motivo,
    incerto: it.incerto,
    status: 'pendente',
    ordem: idx,
  }))

  const { data: inserted, error: errItens } = await supabase
    .from('modelos_pessoais_revisao_itens')
    .insert(rows)
    .select('*')

  if (errItens) {
    return { revisaoId, itens: opts.resultado.itens, error: errItens.message }
  }

  const itens = (inserted || []).map((r) => mapItem(r as Record<string, unknown>))
  return { revisaoId, itens, error: null }
}

export async function vincularRevisaoAoModelo(
  supabase: SupabaseClient,
  revisaoId: string,
  modeloId: string,
): Promise<void> {
  await supabase
    .from('modelos_pessoais_revisoes')
    .update({ modelo_id: modeloId, updated_at: new Date().toISOString() })
    .eq('id', revisaoId)
}

export async function atualizarItensRevisao(
  supabase: SupabaseClient,
  opts: {
    revisaoId: string
    lawyerId: string
    decisoes: Array<{
      id: string
      status: StatusItemRevisaoModelo
      versaoAplicada?: number | null
    }>
  },
): Promise<{ error: string | null }> {
  const agora = new Date().toISOString()
  for (const d of opts.decisoes) {
    const patch: Record<string, unknown> = {
      status: d.status,
    }
    if (d.status === 'corrigido' || d.status === 'ignorado') {
      patch.aprovado_por = opts.lawyerId
      patch.aprovado_em = agora
    }
    if (d.versaoAplicada != null) patch.versao_aplicada = d.versaoAplicada

    const { error } = await supabase
      .from('modelos_pessoais_revisao_itens')
      .update(patch)
      .eq('id', d.id)
      .eq('revisao_id', opts.revisaoId)
    if (error) return { error: error.message }
  }

  const todosResolvidos = opts.decisoes.every((d) => d.status !== 'pendente')
  if (todosResolvidos) {
    await supabase
      .from('modelos_pessoais_revisoes')
      .update({ status: 'concluida', updated_at: agora })
      .eq('id', opts.revisaoId)
  }
  return { error: null }
}

export async function listarRevisoesDoModelo(
  supabase: SupabaseClient,
  modeloId: string,
): Promise<{ data: RevisaoModeloResumo[]; error: string | null }> {
  const { data, error } = await supabase
    .from('modelos_pessoais_revisoes')
    .select('id, modelo_id, status, origem, itens_encontrados, mensagem_vazia, created_at')
    .eq('modelo_id', modeloId)
    .order('created_at', { ascending: false })
    .limit(20)

  if (error) return { data: [], error: error.message }

  const revisoes: RevisaoModeloResumo[] = []
  for (const r of data || []) {
    const { data: itens } = await supabase
      .from('modelos_pessoais_revisao_itens')
      .select('*')
      .eq('revisao_id', r.id)
      .order('ordem', { ascending: true })

    revisoes.push({
      id: r.id,
      modelo_id: r.modelo_id,
      status: r.status,
      origem: r.origem,
      itens_encontrados: r.itens_encontrados,
      mensagem_vazia: r.mensagem_vazia,
      created_at: r.created_at,
      itens: (itens || []).map((it) => mapItem(it as Record<string, unknown>)),
    })
  }
  return { data: revisoes, error: null }
}
