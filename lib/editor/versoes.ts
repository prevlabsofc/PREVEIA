/**
 * CRUD de versões do documento (tabela public.documento_versoes).
 * Types locais — NÃO edita database.types.ts (multi-agente).
 */

import { createClientComponentClient } from '@/lib/supabase/client'
import { asRows } from '@/lib/supabase/as-db-patch'
import type { DocumentoVersao, DocumentoVersaoInsert, OrigemVersao } from '@/lib/editor/types'

type VersoesBuilder = {
  select: (cols?: string) => VersoesBuilder
  insert: (row: DocumentoVersaoInsert) => VersoesBuilder
  delete: () => VersoesBuilder
  eq: (col: string, val: string) => VersoesBuilder
  order: (col: string, opts?: { ascending?: boolean }) => VersoesBuilder
  limit: (n: number) => VersoesBuilder
  single: () => PromiseLike<{
    data: DocumentoVersao | null
    error: { message: string; code?: string } | null
  }>
  maybeSingle: () => PromiseLike<{
    data: DocumentoVersao | null
    error: { message: string; code?: string } | null
  }>
  then: PromiseLike<{
    data: DocumentoVersao[] | null
    error: { message: string; code?: string } | null
  }>['then']
}

function fromVersoes(): VersoesBuilder {
  const supabase = createClientComponentClient()
  // Cast estruturado (não `any`): tabela ainda fora de database.types.ts.
  return (
    supabase as unknown as { from: (t: 'documento_versoes') => VersoesBuilder }
  ).from('documento_versoes')
}

export async function listarVersoes(
  documentId: string,
): Promise<{ data: DocumentoVersao[]; error: string | null }> {
  const { data, error } = await fromVersoes()
    .select(
      'id, document_id, lawyer_id, office_id, conteudo, origem, rotulo, created_at',
    )
    .eq('document_id', documentId)
    .order('created_at', { ascending: false })

  if (error) return { data: [], error: error.message }
  return { data: asRows<DocumentoVersao[]>(data ?? []), error: null }
}

export async function criarVersao(
  input: DocumentoVersaoInsert,
): Promise<{ data: DocumentoVersao | null; error: string | null }> {
  const { data, error } = await fromVersoes()
    .insert({
      document_id: input.document_id,
      lawyer_id: input.lawyer_id,
      office_id: input.office_id ?? null,
      conteudo: input.conteudo,
      origem: input.origem ?? 'manual',
      rotulo: input.rotulo ?? null,
    })
    .select(
      'id, document_id, lawyer_id, office_id, conteudo, origem, rotulo, created_at',
    )
    .single()

  if (error) return { data: null, error: error.message }
  return { data: asRows<DocumentoVersao | null>(data), error: null }
}

/**
 * Restaura o conteúdo de uma versão (grava nova linha origem=manual
 * com rótulo "Restaurado", sem sobrescrever histórico).
 */
export async function restaurarVersao(opts: {
  versaoId: string
  lawyerId: string
  officeId?: string | null
  rotulo?: string
}): Promise<{ conteudo: string | null; novaVersao: DocumentoVersao | null; error: string | null }> {
  const { data: origem, error: errGet } = await fromVersoes()
    .select(
      'id, document_id, lawyer_id, office_id, conteudo, origem, rotulo, created_at',
    )
    .eq('id', opts.versaoId)
    .maybeSingle()

  if (errGet) return { conteudo: null, novaVersao: null, error: errGet.message }
  if (!origem) return { conteudo: null, novaVersao: null, error: 'Versão não encontrada' }

  const criado = await criarVersao({
    document_id: origem.document_id,
    lawyer_id: opts.lawyerId,
    office_id: opts.officeId ?? origem.office_id,
    conteudo: origem.conteudo,
    origem: 'restaurado',
    rotulo: opts.rotulo ?? `Restaurado de ${new Date(origem.created_at).toLocaleString('pt-BR')}`,
  })

  return {
    conteudo: origem.conteudo,
    novaVersao: criado.data,
    error: criado.error,
  }
}

export function rotuloOrigem(origem: OrigemVersao): string {
  switch (origem) {
    case 'gerado':
      return 'Gerado'
    case 'chat':
      return 'Chat IA'
    case 'correcao_automatica':
      return 'Correção automática'
    case 'restaurado':
      return 'Restaurado'
    case 'manual':
    default:
      return 'Edição manual'
  }
}
