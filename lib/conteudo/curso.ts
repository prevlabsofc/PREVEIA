/**
 * Queries server-side do curso (módulos, aulas, progresso).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { asRows } from '@/lib/supabase/as-db-patch'
import {
  rowCursoAula,
  rowCursoMaterial,
  rowCursoModulo,
  rowProgresso,
  rowAcesso,
} from '@/lib/conteudo/mappers'
import type {
  AcessoConteudo,
  AulaProgresso,
  CursoAula,
  CursoMaterial,
  CursoModulo,
} from '@/lib/conteudo/tipos'
import { BUCKET_CONTEUDO_CURSO } from '@/lib/conteudo/tipos'
import { urlAssinadaTemporaria } from '@/lib/armazenamento/uso'
import type { Database } from '@/lib/supabase/database.types'

type Client = SupabaseClient<Database>

export type ModuloComAulas = CursoModulo & {
  aulas: CursoAula[]
}

export async function listarModulosCurso(
  supabase: Client,
  opts?: { admin?: boolean },
): Promise<CursoModulo[]> {
  let q = supabase
    .from('conteudo_curso_modulos')
    .select('*')
    .order('ordem', { ascending: true })
    .order('titulo', { ascending: true })
    .limit(200)

  if (!opts?.admin) q = q.eq('publicado', true)

  const { data, error } = await q
  if (error) throw new Error(error.message)
  return asRows<Record<string, unknown>[]>(data).map(rowCursoModulo)
}

export async function listarAulasDoModulo(
  supabase: Client,
  moduloId: string,
  opts?: { admin?: boolean },
): Promise<CursoAula[]> {
  let q = supabase
    .from('conteudo_curso_aulas')
    .select('*')
    .eq('modulo_id', moduloId)
    .order('ordem', { ascending: true })
    .limit(500)

  if (!opts?.admin) q = q.eq('publicado', true)

  const { data, error } = await q
  if (error) throw new Error(error.message)
  return asRows<Record<string, unknown>[]>(data).map(rowCursoAula)
}

export async function listarCursoCompleto(
  supabase: Client,
  opts?: { admin?: boolean },
): Promise<ModuloComAulas[]> {
  const modulos = await listarModulosCurso(supabase, opts)
  const out: ModuloComAulas[] = []
  for (const m of modulos) {
    const aulas = await listarAulasDoModulo(supabase, m.id, opts)
    out.push({ ...m, aulas })
  }
  return out
}

export async function obterAula(
  supabase: Client,
  aulaId: string,
): Promise<CursoAula | null> {
  const { data, error } = await supabase
    .from('conteudo_curso_aulas')
    .select('*')
    .eq('id', aulaId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) return null
  return rowCursoAula(data as Record<string, unknown>)
}

export async function obterModulo(
  supabase: Client,
  moduloId: string,
): Promise<CursoModulo | null> {
  const { data, error } = await supabase
    .from('conteudo_curso_modulos')
    .select('*')
    .eq('id', moduloId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) return null
  return rowCursoModulo(data as Record<string, unknown>)
}

export async function listarMateriaisAula(
  supabase: Client,
  aulaId: string,
): Promise<CursoMaterial[]> {
  const { data, error } = await supabase
    .from('conteudo_curso_materiais')
    .select('*')
    .eq('aula_id', aulaId)
    .order('ordem', { ascending: true })
  if (error) throw new Error(error.message)
  return asRows<Record<string, unknown>[]>(data).map(rowCursoMaterial)
}

export async function listarProgressoUsuario(
  supabase: Client,
  lawyerId: string,
): Promise<AulaProgresso[]> {
  const { data, error } = await supabase
    .from('conteudo_aula_progresso')
    .select('*')
    .eq('lawyer_id', lawyerId)
  if (error) throw new Error(error.message)
  return asRows<Record<string, unknown>[]>(data).map(rowProgresso)
}

export async function marcarAulaConcluida(
  supabase: Client,
  lawyerId: string,
  aulaId: string,
  concluida: boolean,
): Promise<void> {
  if (concluida) {
    const { error } = await supabase.from('conteudo_aula_progresso').upsert(
      {
        aula_id: aulaId,
        lawyer_id: lawyerId,
        concluido_em: new Date().toISOString(),
      },
      { onConflict: 'aula_id,lawyer_id' },
    )
    if (error) throw new Error(error.message)
    return
  }
  const { error } = await supabase
    .from('conteudo_aula_progresso')
    .delete()
    .eq('aula_id', aulaId)
    .eq('lawyer_id', lawyerId)
  if (error) throw new Error(error.message)
}

export async function reordenarItens(
  supabase: Client,
  tabela: 'conteudo_curso_modulos' | 'conteudo_curso_aulas' | 'conteudo_modelos_prontos',
  idsOrdenados: string[],
): Promise<void> {
  for (let i = 0; i < idsOrdenados.length; i++) {
    const id = idsOrdenados[i]
    if (!id) continue
    const { error } = await supabase
      .from(tabela)
      .update({ ordem: i })
      .eq('id', id)
    if (error) throw new Error(error.message)
  }
}

export async function listarAcessosRecurso(
  supabase: Client,
  recursoTipo: 'modelo' | 'modulo' | 'aula',
  recursoId: string,
): Promise<AcessoConteudo[]> {
  const { data, error } = await supabase
    .from('conteudo_acessos')
    .select('*')
    .eq('recurso_tipo', recursoTipo)
    .eq('recurso_id', recursoId)
  if (error) throw new Error(error.message)
  return asRows<Record<string, unknown>[]>(data).map(rowAcesso)
}

export async function urlAssinadaCurso(
  supabase: Client,
  path: string,
  expiresIn = 3600,
): Promise<string | null> {
  return urlAssinadaTemporaria(supabase, {
    bucket: BUCKET_CONTEUDO_CURSO,
    path,
    expiresIn,
  })
}

export function progressoPct(
  aulas: CursoAula[],
  concluidas: Set<string>,
): number {
  if (aulas.length === 0) return 0
  const n = aulas.filter((a) => concluidas.has(a.id)).length
  return Math.round((n / aulas.length) * 100)
}
