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
import { BUCKET_CONTEUDO_MODELOS, BUCKET_MODELOS_BASE } from '@/lib/conteudo/tipos'
import { urlAssinadaTemporaria } from '@/lib/armazenamento/uso'
import type { Database } from '@/lib/supabase/database.types'
import { contemTodasPalavras } from '@/lib/busca-texto'

type Client = SupabaseClient<Database>

function bucketDoPath(storagePath: string | null | undefined): string {
  const p = String(storagePath || '')
  if (
    p.startsWith('originais/') ||
    p.startsWith('custodio/') ||
    p.startsWith('generico/') ||
    p.startsWith('proprio/')
  ) {
    return BUCKET_MODELOS_BASE
  }
  return BUCKET_CONTEUDO_MODELOS
}

async function baixarBytesPath(
  supabase: Client,
  storagePath: string,
): Promise<Buffer | null> {
  const bucket = bucketDoPath(storagePath)
  const { data, error } = await supabase.storage.from(bucket).download(storagePath)
  if (error || !data) {
    // Fallback: tentar o outro bucket (legado ↔ novo)
    const outro =
      bucket === BUCKET_MODELOS_BASE ? BUCKET_CONTEUDO_MODELOS : BUCKET_MODELOS_BASE
    const second = await supabase.storage.from(outro).download(storagePath)
    if (second.error || !second.data) return null
    return Buffer.from(await second.data.arrayBuffer())
  }
  return Buffer.from(await data.arrayBuffer())
}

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

  const { data, error } = await q
  if (error) throw new Error(error.message)
  const rows = asRows<Record<string, unknown>[]>(data).map(rowModeloPronto)
  const termo = filtros.q?.trim()
  if (!termo) return rows
  return rows.filter((m) =>
    contemTodasPalavras(
      [m.titulo, m.descricao, m.beneficio, m.categoria],
      termo,
    ),
  )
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
  expiresIn = 600,
): Promise<string | null> {
  const path =
    modelo.arquivo_imprimir_path ||
    modelo.arquivo_template_path ||
    modelo.arquivo_path
  if (!path) return null
  return urlAssinadaTemporaria(supabase, {
    bucket: bucketDoPath(path),
    path,
    expiresIn,
  })
}

export async function baixarBytesModelo(
  supabase: Client,
  modelo: ModeloPronto,
): Promise<Buffer | null> {
  const path =
    modelo.arquivo_template_path ||
    modelo.arquivo_path ||
    modelo.arquivo_imprimir_path
  if (!path) return null
  return baixarBytesPath(supabase, path)
}

export async function baixarBytesImprimir(
  supabase: Client,
  modelo: ModeloPronto,
): Promise<Buffer | null> {
  const path =
    modelo.arquivo_imprimir_path ||
    modelo.arquivo_path ||
    modelo.arquivo_template_path
  if (!path) return null
  return baixarBytesPath(supabase, path)
}

export async function baixarBytesTemplate(
  supabase: Client,
  modelo: ModeloPronto,
): Promise<Buffer | null> {
  const path =
    modelo.arquivo_template_path ||
    modelo.arquivo_path ||
    modelo.arquivo_imprimir_path
  if (!path) return null
  return baixarBytesPath(supabase, path)
}

export async function obterModeloPorSlug(
  supabase: Client,
  slug: string,
): Promise<ModeloPronto | null> {
  const { data, error } = await supabase
    .from('conteudo_modelos_prontos')
    .select('*')
    .eq('slug', slug)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) return null
  return rowModeloPronto(data as Record<string, unknown>)
}

export async function obterModeloPorChaveFamilia(
  supabase: Client,
  chave: string,
  familia: 'custodio' | 'generico',
): Promise<ModeloPronto | null> {
  const { data, error } = await supabase
    .from('conteudo_modelos_prontos')
    .select('*')
    .eq('chave_modelo', chave)
    .eq('familia', familia)
    .limit(1)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) return null
  return rowModeloPronto(data as Record<string, unknown>)
}

export function categoriasUnicas(modelos: ModeloPronto[]): string[] {
  return [...new Set(modelos.map((m) => m.categoria).filter(Boolean))].sort()
}

export function beneficiosUnicos(modelos: ModeloPronto[]): string[] {
  return [...new Set(modelos.map((m) => m.beneficio).filter(Boolean))].sort()
}
