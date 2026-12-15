import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import type {
  ConteudoModeloPreenchimento,
  ModeloPreenchimentoRow,
} from '@/lib/modelos-preenchimento/tipos'
import { sanitizarConteudoModelo } from '@/lib/modelos-preenchimento/extrair'

type Db = SupabaseClient<Database>

function parseConteudo(raw: unknown): ConteudoModeloPreenchimento {
  if (!raw || typeof raw !== 'object') return { textos: {}, marcacoes: {} }
  const o = raw as Record<string, unknown>
  const textos =
    o.textos && typeof o.textos === 'object' && !Array.isArray(o.textos)
      ? (o.textos as Record<string, string>)
      : {}
  const marcacoes =
    o.marcacoes &&
    typeof o.marcacoes === 'object' &&
    !Array.isArray(o.marcacoes)
      ? (o.marcacoes as Record<string, string | string[] | boolean>)
      : {}
  return { textos, marcacoes }
}

function rowToModelo(row: Database['public']['Tables']['modelos_preenchimento']['Row']): ModeloPreenchimentoRow {
  return {
    id: row.id,
    office_id: row.office_id,
    autor_id: row.autor_id,
    tipo_peca: row.tipo_peca,
    nome: row.nome,
    conteudo: parseConteudo(row.conteudo),
    padrao: row.padrao,
    compartilhado: row.compartilhado,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
}

export async function listarModelosPreenchimento(
  supabase: Db,
  opts: { officeId: string; userId: string; tipoPeca?: string },
) {
  let q = supabase
    .from('modelos_preenchimento')
    .select(
      'id, nome, tipo_peca, padrao, compartilhado, autor_id, updated_at, conteudo',
    )
    .eq('office_id', opts.officeId)
    .or(`autor_id.eq.${opts.userId},compartilhado.eq.true`)
    .order('updated_at', { ascending: false })
  if (opts.tipoPeca) q = q.eq('tipo_peca', opts.tipoPeca)
  const { data, error } = await q
  if (error) {
    return { data: null as ModeloPreenchimentoRow[] | null, error: error.message }
  }
  const rows = (data || []).map(r => {
    const conteudo = parseConteudo(r.conteudo)
    return {
      id: r.id,
      office_id: opts.officeId,
      autor_id: r.autor_id,
      tipo_peca: r.tipo_peca,
      nome: r.nome,
      conteudo,
      padrao: r.padrao,
      compartilhado: r.compartilhado,
      created_at: r.updated_at,
      updated_at: r.updated_at,
    } satisfies ModeloPreenchimentoRow
  })
  return { data: rows, error: null }
}

export async function obterModeloPreenchimento(
  supabase: Db,
  id: string,
) {
  const { data, error } = await supabase
    .from('modelos_preenchimento')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  if (error) return { data: null, error: error.message }
  if (!data) return { data: null, error: 'not_found' }
  return { data: rowToModelo(data), error: null }
}

async function limparPadraoAnterior(
  supabase: Db,
  opts: {
    officeId: string
    autorId: string
    tipoPeca: string
    compartilhado: boolean
    excetoId?: string
  },
) {
  let q = supabase
    .from('modelos_preenchimento')
    .update({ padrao: false, updated_at: new Date().toISOString() })
    .eq('office_id', opts.officeId)
    .eq('tipo_peca', opts.tipoPeca)
    .eq('padrao', true)
  if (opts.compartilhado) {
    q = q.eq('compartilhado', true)
  } else {
    q = q.eq('autor_id', opts.autorId).eq('compartilhado', false)
  }
  if (opts.excetoId) q = q.neq('id', opts.excetoId)
  await q
}

export async function salvarModeloPreenchimento(
  supabase: Db,
  opts: {
    officeId: string
    autorId: string
    tipoPeca: string
    nome: string
    conteudo: ConteudoModeloPreenchimento
    padrao: boolean
    compartilhado: boolean
    substituirId?: string | null
  },
) {
  const nome = opts.nome.trim()
  if (!nome) return { data: null, error: 'Informe o nome do modelo.' }

  const conteudo = sanitizarConteudoModelo(opts.tipoPeca, opts.conteudo)
  const now = new Date().toISOString()

  if (opts.padrao) {
    await limparPadraoAnterior(supabase, {
      officeId: opts.officeId,
      autorId: opts.autorId,
      tipoPeca: opts.tipoPeca,
      compartilhado: opts.compartilhado,
      excetoId: opts.substituirId || undefined,
    })
  }

  if (opts.substituirId) {
    const { data, error } = await supabase
      .from('modelos_preenchimento')
      .update({
        nome,
        conteudo,
        padrao: opts.padrao,
        compartilhado: opts.compartilhado,
        updated_at: now,
      })
      .eq('id', opts.substituirId)
      .select('*')
      .single()
    if (error) return { data: null, error: error.message }
    return { data: rowToModelo(data), error: null }
  }

  const { data: existente } = await supabase
    .from('modelos_preenchimento')
    .select('id')
    .eq('office_id', opts.officeId)
    .eq('autor_id', opts.autorId)
    .eq('tipo_peca', opts.tipoPeca)
    .eq('nome', nome)
    .maybeSingle()

  if (existente?.id) {
    return {
      data: null,
      error: 'duplicate' as const,
      duplicateId: existente.id,
    }
  }

  const { data, error } = await supabase
    .from('modelos_preenchimento')
    .insert({
      office_id: opts.officeId,
      autor_id: opts.autorId,
      tipo_peca: opts.tipoPeca,
      nome,
      conteudo,
      padrao: opts.padrao,
      compartilhado: opts.compartilhado,
      updated_at: now,
    })
    .select('*')
    .single()

  if (error) {
    if (error.code === '23505') {
      return { data: null, error: 'duplicate' }
    }
    return { data: null, error: error.message }
  }
  return { data: rowToModelo(data), error: null }
}

export async function atualizarModeloPreenchimento(
  supabase: Db,
  id: string,
  patch: Partial<{
    nome: string
    conteudo: ConteudoModeloPreenchimento
    padrao: boolean
    compartilhado: boolean
    tipoPeca: string
  }>,
  ctx: { officeId: string; autorId: string },
) {
  const { data: atual } = await obterModeloPreenchimento(supabase, id)
  if (!atual) return { data: null, error: 'not_found' }

  const tipoPeca = patch.tipoPeca || atual.tipo_peca
  const compartilhado = patch.compartilhado ?? atual.compartilhado
  const padrao = patch.padrao ?? atual.padrao

  if (padrao) {
    await limparPadraoAnterior(supabase, {
      officeId: ctx.officeId,
      autorId: atual.autor_id,
      tipoPeca,
      compartilhado,
      excetoId: id,
    })
  }

  const upd: Database['public']['Tables']['modelos_preenchimento']['Update'] = {
    updated_at: new Date().toISOString(),
  }
  if (patch.nome !== undefined) upd.nome = patch.nome.trim()
  if (patch.conteudo !== undefined) {
    upd.conteudo = sanitizarConteudoModelo(tipoPeca, patch.conteudo)
  }
  if (patch.padrao !== undefined) upd.padrao = patch.padrao
  if (patch.compartilhado !== undefined) upd.compartilhado = patch.compartilhado

  const { data, error } = await supabase
    .from('modelos_preenchimento')
    .update(upd)
    .eq('id', id)
    .select('*')
    .single()
  if (error) return { data: null, error: error.message }
  return { data: rowToModelo(data), error: null }
}

export async function excluirModeloPreenchimento(supabase: Db, id: string) {
  const { error } = await supabase.from('modelos_preenchimento').delete().eq('id', id)
  if (error) return { error: error.message }
  return { error: null }
}

export async function buscarModeloPadrao(
  supabase: Db,
  opts: { officeId: string; userId: string; tipoPeca: string },
): Promise<ModeloPreenchimentoRow | null> {
  const { data: comp } = await supabase
    .from('modelos_preenchimento')
    .select('*')
    .eq('office_id', opts.officeId)
    .eq('tipo_peca', opts.tipoPeca)
    .eq('compartilhado', true)
    .eq('padrao', true)
    .maybeSingle()
  if (comp) return rowToModelo(comp)

  const { data: pessoal } = await supabase
    .from('modelos_preenchimento')
    .select('*')
    .eq('office_id', opts.officeId)
    .eq('tipo_peca', opts.tipoPeca)
    .eq('autor_id', opts.userId)
    .eq('compartilhado', false)
    .eq('padrao', true)
    .maybeSingle()
  if (pessoal) return rowToModelo(pessoal)
  return null
}