import 'server-only'

/**
 * Leitura/gravação de documentos (petições) no escopo do usuário/escritório.
 */

import { carregarMembrosEscritorio } from '@/lib/equipe'
import { asDbPatch } from '@/lib/supabase/as-db-patch'
import type { ChatAcoesSupabase } from '@/lib/chat-acoes/tipos'

export type DocumentoPeticaoChat = {
  id: string
  title: string | null
  content: string
  agentType: string | null
  clientId: string | null
  clientName: string | null
  formData: Record<string, unknown> | null
  revisaoStatus: string | null
  lawyerId: string | null
}

async function idsMembros(
  supabase: ChatAcoesSupabase,
  userId: string,
  officeId: string | null,
): Promise<string[]> {
  const membros = await carregarMembrosEscritorio(
    supabase,
    userId,
    officeId ? [officeId] : null,
  )
  const ids = membros.map((m) => m.id)
  if (!ids.includes(userId)) ids.push(userId)
  return ids
}

export async function carregarDocumentoPeticao(
  supabase: ChatAcoesSupabase,
  opts: {
    userId: string
    officeId: string | null
    documentId: string
  },
): Promise<
  | { ok: true; doc: DocumentoPeticaoChat }
  | { ok: false; codigo: 'nao_encontrado' | 'erro'; mensagem: string }
> {
  const id = opts.documentId.trim()
  if (!id) {
    return { ok: false, codigo: 'nao_encontrado', mensagem: 'Informe o id do documento.' }
  }

  const membros = await idsMembros(supabase, opts.userId, opts.officeId)
  const { data, error } = await supabase
    .from('documents')
    .select(
      'id, title, content, agent_type, client_id, client_name, form_data, revisao_status, lawyer_id, edicoes_pos_geracao',
    )
    .eq('id', id)
    .maybeSingle()

  if (error) {
    return { ok: false, codigo: 'erro', mensagem: error.message }
  }
  if (!data || !data.lawyer_id || !membros.includes(String(data.lawyer_id))) {
    return {
      ok: false,
      codigo: 'nao_encontrado',
      mensagem: 'Documento não encontrado no escritório.',
    }
  }

  const formData =
    data.form_data && typeof data.form_data === 'object' && !Array.isArray(data.form_data)
      ? (data.form_data as Record<string, unknown>)
      : null

  return {
    ok: true,
    doc: {
      id: String(data.id),
      title: data.title ? String(data.title) : null,
      content: String(data.content || ''),
      agentType: data.agent_type ? String(data.agent_type) : null,
      clientId: data.client_id ? String(data.client_id) : null,
      clientName: data.client_name ? String(data.client_name) : null,
      formData,
      revisaoStatus: data.revisao_status ? String(data.revisao_status) : null,
      lawyerId: data.lawyer_id ? String(data.lawyer_id) : null,
    },
  }
}

/** Persiste conteúdo corrigido (nova edição / “versão” do texto). */
export async function salvarConteudoPeticao(
  supabase: ChatAcoesSupabase,
  opts: {
    documentId: string
    content: string
    edicoesAnteriores?: number | null
  },
): Promise<{ ok: true } | { ok: false; mensagem: string }> {
  const edicoes =
    typeof opts.edicoesAnteriores === 'number' && Number.isFinite(opts.edicoesAnteriores)
      ? opts.edicoesAnteriores + 1
      : 1

  // Sem updated_at no patch até a migration 20270351 (produção: coluna inexistente).
  // Após aplicar a migration, o trigger BEFORE UPDATE preenche updated_at.
  const { error } = await supabase
    .from('documents')
    .update(
      asDbPatch<'documents'>({
        content: opts.content,
        edicoes_pos_geracao: edicoes,
      }),
    )
    .eq('id', opts.documentId)

  if (error) return { ok: false, mensagem: error.message }
  return { ok: true }
}

export async function edicoesPosGeracao(
  supabase: ChatAcoesSupabase,
  documentId: string,
): Promise<number> {
  const { data } = await supabase
    .from('documents')
    .select('edicoes_pos_geracao')
    .eq('id', documentId)
    .maybeSingle()
  return Number(data?.edicoes_pos_geracao) || 0
}
