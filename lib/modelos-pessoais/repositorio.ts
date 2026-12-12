/**
 * CRUD de modelos pessoais + versões (Supabase).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type {
  ModeloPessoal,
  ModeloPessoalUso,
  ModeloPessoalVersao,
  OrigemArquivoModelo,
  OrigemCriacaoModelo,
  RegraSecaoModelo,
  VariavelModeloPessoal,
  VisibilidadeModeloPessoal,
} from './tipos'
import { BUCKET_MODELOS_PESSOAIS } from './tipos'

const COLS =
  'id, lawyer_id, autor_id, office_id, nome, titulo, tipo, categoria, conteudo, compartilhado, visibilidade, arquivo_original_path, arquivo_original_nome, arquivo_mime, arquivo_template_path, preview_original, preview_clone, variaveis, versao, status, aviso_pdf, origem_arquivo, revisao_visual_confirmada, pdf_escaneado, usos_count, regras_secoes, beneficio, origem_criacao, created_at, updated_at'

function parseRegrasSecoes(raw: unknown): RegraSecaoModelo[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((r): r is Record<string, unknown> => Boolean(r) && typeof r === 'object')
    .map((r, i) => ({
      id: String(r.id || `secao_${i + 1}`),
      titulo: String(r.titulo || `Seção ${i + 1}`),
      deve: String(r.deve || ''),
      nao_deve: String(r.nao_deve || ''),
    }))
}

function parseVariaveis(raw: unknown): VariavelModeloPessoal[] {
  if (Array.isArray(raw)) return raw as VariavelModeloPessoal[]
  if (typeof raw === 'string') {
    try {
      const j = JSON.parse(raw)
      return Array.isArray(j) ? j : []
    } catch {
      return []
    }
  }
  return []
}

export function normalizeModeloPessoal(
  row: Record<string, unknown> | null | undefined,
  autorNome?: string | null,
): ModeloPessoal | null {
  if (!row?.id) return null
  const nome = String(row.nome ?? row.titulo ?? 'Modelo sem nome')
  return {
    id: String(row.id),
    lawyer_id: String(row.lawyer_id ?? ''),
    autor_id: (row.autor_id as string) || (row.lawyer_id as string) || null,
    office_id: (row.office_id as string) || null,
    nome,
    titulo: (row.titulo as string) || nome,
    tipo: (row.tipo as string) || null,
    categoria: (row.categoria as string) || (row.tipo as string) || null,
    conteudo: String(row.conteudo ?? ''),
    compartilhado: Boolean(row.compartilhado),
    visibilidade: ((row.visibilidade as string) ||
      (row.compartilhado ? 'escritorio' : 'privado')) as VisibilidadeModeloPessoal,
    arquivo_original_path: (row.arquivo_original_path as string) || null,
    arquivo_original_nome: (row.arquivo_original_nome as string) || null,
    arquivo_mime: (row.arquivo_mime as string) || null,
    arquivo_template_path: (row.arquivo_template_path as string) || null,
    preview_original: (row.preview_original as string) || null,
    preview_clone: (row.preview_clone as string) || null,
    variaveis: parseVariaveis(row.variaveis),
    versao: Number(row.versao || 1),
    status: (row.status as ModeloPessoal['status']) || 'rascunho',
    aviso_pdf: Boolean(row.aviso_pdf),
    origem_arquivo: (row.origem_arquivo as OrigemArquivoModelo) ||
      (row.aviso_pdf ? 'pdf' : 'docx'),
    revisao_visual_confirmada: Boolean(row.revisao_visual_confirmada),
    pdf_escaneado: Boolean(row.pdf_escaneado),
    usos_count: Number(row.usos_count || 0),
    regras_secoes: parseRegrasSecoes(row.regras_secoes),
    beneficio: (row.beneficio as string) || null,
    origem_criacao: (row.origem_criacao as OrigemCriacaoModelo) || null,
    created_at: String(row.created_at || ''),
    updated_at: String(row.updated_at || row.created_at || ''),
    autor_nome: autorNome ?? null,
  }
}

export async function listarModelosPessoais(
  supabase: SupabaseClient,
  opts: { lawyerId: string; officeId?: string | null; incluirEscritorio?: boolean },
): Promise<{ data: ModeloPessoal[]; error: string | null }> {
  // RLS já filtra: próprios + escritório liberados
  const { data, error } = await supabase
    .from('modelos_pessoais')
    .select(COLS)
    .order('updated_at', { ascending: false })
    .limit(100)

  if (error) {
    // Fallback colunas mínimas
    const fb = await supabase
      .from('modelos_pessoais')
      .select('*')
      .eq('lawyer_id', opts.lawyerId)
      .order('updated_at', { ascending: false })
      .limit(100)
    if (fb.error) return { data: [], error: fb.error.message }
    return {
      data: (fb.data || [])
        .map((r) => normalizeModeloPessoal(r as Record<string, unknown>))
        .filter((m): m is ModeloPessoal => Boolean(m)),
      error: null,
    }
  }

  const rows = (data || []) as Record<string, unknown>[]
  const autorIds = Array.from(
    new Set(rows.map((r) => String(r.autor_id || r.lawyer_id || '')).filter(Boolean)),
  )
  let nomes: Record<string, string> = {}
  if (autorIds.length) {
    const { data: lawyers } = await supabase.from('lawyers').select('id, name').in('id', autorIds)
    nomes = Object.fromEntries((lawyers || []).map((l) => [l.id, l.name || '']))
  }

  return {
    data: rows
      .map((r) =>
        normalizeModeloPessoal(
          r,
          nomes[String(r.autor_id || r.lawyer_id)] || null,
        ),
      )
      .filter((m): m is ModeloPessoal => Boolean(m)),
    error: null,
  }
}

export async function obterModeloPessoal(
  supabase: SupabaseClient,
  id: string,
): Promise<{ data: ModeloPessoal | null; error: string | null }> {
  let data: Record<string, unknown> | null = null
  const full = await supabase.from('modelos_pessoais').select(COLS).eq('id', id).maybeSingle()
  if (full.error) {
    const fb = await supabase.from('modelos_pessoais').select('*').eq('id', id).maybeSingle()
    if (fb.error) return { data: null, error: fb.error.message }
    data = (fb.data as Record<string, unknown>) || null
  } else {
    data = (full.data as Record<string, unknown>) || null
  }
  if (!data) return { data: null, error: null }
  const autorId = String(data.autor_id || data.lawyer_id || '')
  let autorNome: string | null = null
  if (autorId) {
    const { data: l } = await supabase.from('lawyers').select('name').eq('id', autorId).maybeSingle()
    autorNome = l?.name || null
  }
  return { data: normalizeModeloPessoal(data, autorNome), error: null }
}

export async function uploadArquivoModelo(
  supabase: SupabaseClient,
  path: string,
  buffer: Buffer,
  contentType: string,
): Promise<{ path: string | null; error: string | null }> {
  const { error } = await supabase.storage.from(BUCKET_MODELOS_PESSOAIS).upload(path, buffer, {
    contentType,
    upsert: true,
  })
  if (error) return { path: null, error: error.message }
  return { path, error: null }
}

export async function baixarArquivoModelo(
  supabase: SupabaseClient,
  path: string,
): Promise<{ buffer: Buffer | null; error: string | null }> {
  const { data, error } = await supabase.storage.from(BUCKET_MODELOS_PESSOAIS).download(path)
  if (error || !data) return { buffer: null, error: error?.message || 'Arquivo não encontrado' }
  const ab = await data.arrayBuffer()
  return { buffer: Buffer.from(ab), error: null }
}

export async function salvarVersaoModelo(
  supabase: SupabaseClient,
  modelo: ModeloPessoal,
  nota?: string,
  origemEvento?: string,
): Promise<{ error: string | null }> {
  const { error } = await supabase.from('modelos_pessoais_versoes').upsert(
    {
      modelo_id: modelo.id,
      versao: modelo.versao,
      autor_id: modelo.autor_id || modelo.lawyer_id,
      arquivo_template_path: modelo.arquivo_template_path,
      preview_clone: modelo.preview_clone,
      preview_original: modelo.preview_original,
      variaveis: modelo.variaveis,
      conteudo: modelo.conteudo || modelo.preview_clone,
      nota: nota || null,
      origem_evento: origemEvento || null,
    },
    { onConflict: 'modelo_id,versao' },
  )
  return { error: error?.message || null }
}

/**
 * Restaura o modelo para o conteúdo de uma versão anterior,
 * criando uma NOVA versão (não apaga o histórico).
 */
export async function restaurarVersaoModelo(
  supabase: SupabaseClient,
  opts: {
    modelo: ModeloPessoal
    versaoAlvo: ModeloPessoalVersao
    autorId: string
  },
): Promise<{ modelo: ModeloPessoal | null; error: string | null }> {
  const novaVersao = Number(opts.modelo.versao || 1) + 1
  let novoTemplatePath = opts.versaoAlvo.arquivo_template_path

  // Copia o arquivo da versão alvo para um path da nova versão (evita sobrescrever)
  if (opts.versaoAlvo.arquivo_template_path) {
    const { buffer, error: dlErr } = await baixarArquivoModelo(
      supabase,
      opts.versaoAlvo.arquivo_template_path,
    )
    if (!dlErr && buffer) {
      novoTemplatePath = `${opts.autorId}/${opts.modelo.id}/v${novaVersao}-template.docx`
      const up = await uploadArquivoModelo(
        supabase,
        novoTemplatePath,
        buffer,
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      )
      if (up.error) return { modelo: null, error: up.error }
    }
  }

  const patch = {
    arquivo_template_path: novoTemplatePath,
    preview_clone: opts.versaoAlvo.preview_clone,
    preview_original: opts.modelo.preview_original,
    variaveis: opts.versaoAlvo.variaveis,
    conteudo: opts.versaoAlvo.conteudo || opts.versaoAlvo.preview_clone || '',
    versao: novaVersao,
    updated_at: new Date().toISOString(),
  }

  const { data, error } = await supabase
    .from('modelos_pessoais')
    .update(patch)
    .eq('id', opts.modelo.id)
    .select('*')
    .single()
  if (error) return { modelo: null, error: error.message }

  const modelo = normalizeModeloPessoal(data as Record<string, unknown>, opts.modelo.autor_nome)
  if (modelo) {
    await salvarVersaoModelo(
      supabase,
      modelo,
      `Rollback para a versão ${opts.versaoAlvo.versao}`,
      'rollback',
    )
  }
  return { modelo, error: null }
}

export async function listarVersoesModelo(
  supabase: SupabaseClient,
  modeloId: string,
): Promise<{ data: ModeloPessoalVersao[]; error: string | null }> {
  const { data, error } = await supabase
    .from('modelos_pessoais_versoes')
    .select('*')
    .eq('modelo_id', modeloId)
    .order('versao', { ascending: false })
  if (error) return { data: [], error: error.message }
  return {
    data: (data || []).map((r) => ({
      id: r.id,
      modelo_id: r.modelo_id,
      versao: r.versao,
      autor_id: r.autor_id,
      arquivo_template_path: r.arquivo_template_path,
      preview_clone: r.preview_clone,
      variaveis: parseVariaveis(r.variaveis),
      conteudo: r.conteudo,
      nota: r.nota,
      created_at: r.created_at,
    })),
    error: null,
  }
}

/** Mapeia variáveis do modelo + cliente/advogado para o mapa de preenchimento. */
export function montarDadosModeloPessoal(opts: {
  variaveis: VariavelModeloPessoal[]
  extras: Record<string, string>
  mapaClienteAdvogado?: Record<string, string>
}): Record<string, string> {
  const out: Record<string, string> = { ...(opts.mapaClienteAdvogado || {}) }
  for (const v of opts.variaveis) {
    if (v.variavel === false) {
      // Texto fixo: se havia valor_exemplo, mantém; não pede preenchimento
      if (v.valor_exemplo) out[v.chave] = String(v.valor_exemplo)
      continue
    }
    const canon = v.mapa_canonico || ''
    const fromExtra =
      opts.extras[v.chave] ??
      (canon ? opts.extras[canon] : undefined) ??
      (canon ? out[canon] : undefined) ??
      out[v.chave]
    if (fromExtra != null && String(fromExtra).length) {
      out[v.chave] = String(fromExtra)
    } else if (out[v.chave] == null) {
      out[v.chave] = ''
    }
  }
  // extras explícitos
  for (const [k, val] of Object.entries(opts.extras)) {
    if (val != null) out[k] = String(val)
  }
  return out
}

export async function registrarUsoModelo(
  supabase: import('@supabase/supabase-js').SupabaseClient,
  row: {
    modelo_id: string
    lawyer_id: string
    client_id?: string | null
    document_id?: string | null
    task_id?: string | null
    titulo?: string | null
    formato?: 'docx' | 'pdf' | 'zip'
  },
): Promise<void> {
  try {
    await supabase.from('modelos_pessoais_usos').insert({
      modelo_id: row.modelo_id,
      lawyer_id: row.lawyer_id,
      client_id: row.client_id || null,
      document_id: row.document_id || null,
      task_id: row.task_id || null,
      titulo: row.titulo || null,
      formato: row.formato || 'docx',
    })
  } catch {
    /* tabela pode ainda não existir até copiar a migration */
  }
}

export async function listarUsosModelo(
  supabase: import('@supabase/supabase-js').SupabaseClient,
  modeloId: string,
): Promise<{ data: ModeloPessoalUso[]; error: string | null }> {
  const { data, error } = await supabase
    .from('modelos_pessoais_usos')
    .select('id, modelo_id, lawyer_id, client_id, document_id, task_id, titulo, formato, created_at')
    .eq('modelo_id', modeloId)
    .order('created_at', { ascending: false })
    .limit(50)
  if (error) return { data: [], error: error.message }

  const rows = (data || []) as ModeloPessoalUso[]
  const clientIds = Array.from(
    new Set(rows.map((r) => r.client_id).filter(Boolean) as string[]),
  )
  let nomes: Record<string, string> = {}
  if (clientIds.length) {
    const { data: clients } = await supabase
      .from('clients')
      .select('id, name')
      .in('id', clientIds)
    nomes = Object.fromEntries((clients || []).map((c) => [c.id, c.name || '']))
  }
  return {
    data: rows.map((r) => ({
      ...r,
      cliente_nome: r.client_id ? nomes[r.client_id] || null : null,
    })),
    error: null,
  }
}
