/**
 * Queries server-side de modelos prontos (RLS aplica visibilidade).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { asRows } from '@/lib/supabase/as-db-patch'
import { rowModeloPronto, rowAcesso } from '@/lib/conteudo/mappers'
import type {
  AcessoConteudo,
  FiltrosModelosProntos,
  ModeloPronto,
} from '@/lib/conteudo/tipos'
import { BUCKET_CONTEUDO_MODELOS } from '@/lib/conteudo/tipos'
import { urlAssinadaTemporaria } from '@/lib/armazenamento/uso'
import type { Database } from '@/lib/supabase/database.types'

type Client = SupabaseClient<Database>

export async function listarModelosProntos(
  supabase: Client,
  filtros: FiltrosModelosProntos = {},
  opts?: { admin?: boolean },
): Promise<ModeloPronto[]> {
  let q = supabase
    .from('conteudo_modelos_prontos')
    .select('*')
    .order('ordem', { ascending: true })
    .order('titulo', { ascending: true })
    .limit(500)

  if (!opts?.admin) {
    q = q.eq('publicado', true)
  }
  if (filtros.categoria) {
    q = q.eq('categoria', filtros.categoria)
  }
  if (filtros.beneficio) {
    q = q.eq('beneficio', filtros.beneficio)
  }
  if (filtros.q?.trim()) {
    const like = `%${filtros.q.trim().replace(/%/g, '')}%`
    q = q.or(
      `titulo.ilike.${like},descricao.ilike.${like},beneficio.ilike.${like},categoria.ilike.${like}`,
    )
  }

  const { data, error } = await q
  if (error) throw new Error(error.message)
  return asRows<Record<string, unknown>[]>(data).map(rowModeloPronto)
}

export async function obterModeloPronto(
  supabase: Client,
  id: string,
): Promise<ModeloPronto | null> {
  const { data, error } = await supabase
    .from('conteudo_modelos_prontos')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) return null
  return rowModeloPronto(data as Record<string, unknown>)
}

export async function listarAcessosModelo(
  supabase: Client,
  modeloId: string,
): Promise<AcessoConteudo[]> {
  const { data, error } = await supabase
    .from('conteudo_acessos')
    .select('*')
    .eq('recurso_tipo', 'modelo')
    .eq('recurso_id', modeloId)
  if (error) throw new Error(error.message)
  return asRows<Record<string, unknown>[]>(data).map(rowAcesso)
}

export async function salvarAcessosRecurso(
  supabase: Client,
  recursoTipo: 'modelo' | 'modulo' | 'aula',
  recursoId: string,
  acessos: { lawyer_id?: string; office_id?: string }[],
): Promise<void> {
  const { error: delErr } = await supabase
    .from('conteudo_acessos')
    .delete()
    .eq('recurso_tipo', recursoTipo)
    .eq('recurso_id', recursoId)
  if (delErr) throw new Error(delErr.message)

  if (acessos.length === 0) return

  const rows = acessos.map((a) => ({
    recurso_tipo: recursoTipo,
    recurso_id: recursoId,
    lawyer_id: a.lawyer_id || null,
    office_id: a.office_id || null,
  }))
  const { error } = await supabase.from('conteudo_acessos').insert(rows)
  if (error) throw new Error(error.message)
}

export async function salvarAcessosModelo(
  supabase: Client,
  modeloId: string,
  acessos: { lawyer_id?: string; office_id?: string }[],
): Promise<void> {
  return salvarAcessosRecurso(supabase, 'modelo', modeloId, acessos)
}

export async function urlAssinadaModelo(
  supabase: Client,
  modelo: ModeloPronto,
  expiresIn = 3600,
): Promise<string | null> {
  if (!modelo.arquivo_path) return null
  return urlAssinadaTemporaria(supabase, {
    bucket: BUCKET_CONTEUDO_MODELOS,
    path: modelo.arquivo_path,
    expiresIn,
  })
}

export async function baixarBytesModelo(
  supabase: Client,
  modelo: ModeloPronto,
): Promise<Buffer | null> {
  if (!modelo.arquivo_path) return null
  const { data, error } = await supabase.storage
    .from(BUCKET_CONTEUDO_MODELOS)
    .download(modelo.arquivo_path)
  if (error || !data) return null
  const ab = await data.arrayBuffer()
  return Buffer.from(ab)
}

export function categoriasUnicas(modelos: ModeloPronto[]): string[] {
  return [...new Set(modelos.map((m) => m.categoria).filter(Boolean))].sort()
}

export function beneficiosUnicos(modelos: ModeloPronto[]): string[] {
  return [...new Set(modelos.map((m) => m.beneficio).filter(Boolean))].sort()
}
