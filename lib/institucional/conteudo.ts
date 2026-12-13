/**
 * CRUD de conteúdo institucional (orientações, cartilhas, seções).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { asRows } from '@/lib/supabase/as-db-patch'
import type { Database } from '@/lib/supabase/database.types'
import {
  rowConteudoInstitucional,
  rowSecaoInstitucional,
} from '@/lib/institucional/mappers'
import {
  BUCKET_INSTITUCIONAL,
  MAX_SECOES_ESCRITORIO,
  type ConteudoInstitucional,
  type SecaoInstitucional,
  type TipoConteudoInstitucional,
} from '@/lib/institucional/tipos'
import { urlAssinadaTemporaria } from '@/lib/armazenamento/uso'

type Client = SupabaseClient<Database>

export async function listarConteudoInstitucional(
  supabase: Client,
  opts: {
    tipo: TipoConteudoInstitucional
    officeId?: string | null
    secaoId?: string | null
  },
): Promise<ConteudoInstitucional[]> {
  let q = supabase
    .from('conteudo_institucional')
    .select('*')
    .eq('tipo', opts.tipo)
    .eq('ativo', true)
    .order('ordem', { ascending: true })
    .order('titulo', { ascending: true })
    .limit(200)

  if (opts.secaoId) {
    q = q.eq('secao_id', opts.secaoId)
  }

  const { data, error } = await q
  if (error) throw new Error(error.message)
  return asRows<Record<string, unknown>[]>(data).map(rowConteudoInstitucional)
}

export async function obterConteudoInstitucional(
  supabase: Client,
  id: string,
): Promise<ConteudoInstitucional | null> {
  const { data, error } = await supabase
    .from('conteudo_institucional')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) return null
  return rowConteudoInstitucional(data as Record<string, unknown>)
}

export async function criarConteudoEscritorio(
  supabase: Client,
  input: {
    tipo: TipoConteudoInstitucional
    titulo: string
    corpo?: string
    arquivo_path?: string | null
    office_id: string
    owner_id: string
    secao_id?: string | null
    ordem?: number
  },
): Promise<ConteudoInstitucional> {
  const { data, error } = await supabase
    .from('conteudo_institucional')
    .insert({
      tipo: input.tipo,
      titulo: input.titulo.trim(),
      corpo: (input.corpo || 'Conteúdo em preparação').trim(),
      arquivo_path: input.arquivo_path ?? null,
      origem: 'escritorio',
      office_id: input.office_id,
      owner_id: input.owner_id,
      visibilidade: 'escritorio',
      ativo: true,
      secao_id: input.secao_id ?? null,
      ordem: input.ordem ?? 100,
    })
    .select('*')
    .single()
  if (error || !data) throw new Error(error?.message || 'falha_ao_criar')
  return rowConteudoInstitucional(data as Record<string, unknown>)
}

export async function atualizarConteudoInstitucional(
  supabase: Client,
  id: string,
  patch: {
    titulo?: string
    corpo?: string
    arquivo_path?: string | null
    ativo?: boolean
    ordem?: number
  },
): Promise<void> {
  const { error } = await supabase
    .from('conteudo_institucional')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw new Error(error.message)
}

export async function listarSecoesInstitucionais(
  supabase: Client,
  officeId: string,
): Promise<SecaoInstitucional[]> {
  const { data, error } = await supabase
    .from('secoes_institucionais')
    .select('*')
    .eq('office_id', officeId)
    .order('ordem', { ascending: true })
    .limit(MAX_SECOES_ESCRITORIO)
  if (error) throw new Error(error.message)
  return asRows<Record<string, unknown>[]>(data).map(rowSecaoInstitucional)
}

export async function criarSecaoInstitucional(
  supabase: Client,
  input: {
    office_id: string
    nome: string
    icone?: string
    ordem?: number
  },
): Promise<SecaoInstitucional> {
  const existentes = await listarSecoesInstitucionais(supabase, input.office_id)
  if (existentes.length >= MAX_SECOES_ESCRITORIO) {
    throw new Error(`Limite de ${MAX_SECOES_ESCRITORIO} seções atingido`)
  }
  const { data, error } = await supabase
    .from('secoes_institucionais')
    .insert({
      office_id: input.office_id,
      nome: input.nome.trim(),
      icone: input.icone || 'folder',
      ordem: input.ordem ?? existentes.length + 1,
    })
    .select('*')
    .single()
  if (error || !data) throw new Error(error?.message || 'falha_ao_criar_secao')
  return rowSecaoInstitucional(data as Record<string, unknown>)
}

export async function atualizarSecaoInstitucional(
  supabase: Client,
  id: string,
  patch: { nome?: string; icone?: string; ordem?: number },
): Promise<void> {
  const { error } = await supabase
    .from('secoes_institucionais')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw new Error(error.message)
}

export async function removerSecaoInstitucional(
  supabase: Client,
  id: string,
): Promise<void> {
  const { error } = await supabase
    .from('secoes_institucionais')
    .delete()
    .eq('id', id)
  if (error) throw new Error(error.message)
}

export async function urlAssinadaInstitucional(
  supabase: Client,
  path: string | null | undefined,
  expiresIn = 3600,
): Promise<string | null> {
  if (!path) return null
  return urlAssinadaTemporaria(supabase, {
    bucket: BUCKET_INSTITUCIONAL,
    path,
    expiresIn,
  })
}

export async function uploadArquivoInstitucional(
  supabase: Client,
  opts: {
    file: File | Blob
    path: string
    contentType?: string
  },
): Promise<string> {
  const { error } = await supabase.storage
    .from(BUCKET_INSTITUCIONAL)
    .upload(opts.path, opts.file, {
      contentType: opts.contentType || 'application/octet-stream',
      upsert: true,
    })
  if (error) throw new Error(error.message)
  return opts.path
}
