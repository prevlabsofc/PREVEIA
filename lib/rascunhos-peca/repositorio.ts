import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { contarCamposFaltandoPeca } from '@/lib/rascunhos-peca/campos-faltando'
import { parseDadosRascunhoPeca } from '@/lib/rascunhos-peca/serializar'
import type {
  DadosRascunhoPeca,
  RascunhoPecaDetalhe,
  RascunhoPecaResumo,
} from '@/lib/rascunhos-peca/tipos'

type Db = SupabaseClient<Database>
type Row = Database['public']['Tables']['rascunhos_peca']['Row']

function rowToResumo(
  row: Pick<
    Row,
    'id' | 'tipo_peca' | 'titulo' | 'campos_faltando' | 'updated_at' | 'dados'
  >,
): RascunhoPecaResumo {
  const dados = parseDadosRascunhoPeca(row.dados)
  const fd = dados?.formData || {}
  const nomeForm = String(fd.nome || '').trim()
  return {
    id: row.id,
    tipo_peca: row.tipo_peca,
    titulo: row.titulo,
    campos_faltando: row.campos_faltando,
    updated_at: row.updated_at,
    cliente_nome: nomeForm || null,
  }
}

export async function listarRascunhosPeca(
  supabase: Db,
  opts: { userId: string; tipoPeca?: string; busca?: string },
): Promise<{ data: RascunhoPecaResumo[] | null; error: string | null }> {
  let q = supabase
    .from('rascunhos_peca')
    .select('id, tipo_peca, titulo, campos_faltando, updated_at, dados')
    .eq('user_id', opts.userId)
    .order('updated_at', { ascending: false })
  if (opts.tipoPeca) q = q.eq('tipo_peca', opts.tipoPeca)
  const { data, error } = await q
  if (error) return { data: null, error: error.message }
  let rows = (data || []).map(rowToResumo)
  const busca = (opts.busca || '').trim().toLowerCase()
  if (busca) {
    rows = rows.filter((r) => {
      const cli = (r.cliente_nome || 'sem cliente').toLowerCase()
      return (
        r.titulo.toLowerCase().includes(busca) ||
        r.tipo_peca.toLowerCase().includes(busca) ||
        cli.includes(busca)
      )
    })
  }
  return { data: rows, error: null }
}

export async function obterRascunhoPeca(
  supabase: Db,
  id: string,
): Promise<{ data: RascunhoPecaDetalhe | null; error: string | null }> {
  const { data, error } = await supabase
    .from('rascunhos_peca')
    .select('id, tipo_peca, titulo, campos_faltando, updated_at, dados')
    .eq('id', id)
    .maybeSingle()
  if (error) return { data: null, error: error.message }
  if (!data) return { data: null, error: 'not_found' }
  const dados = parseDadosRascunhoPeca(data.dados)
  if (!dados) return { data: null, error: 'dados_invalidos' }
  const resumo = rowToResumo(data)
  return {
    data: { ...resumo, dados },
    error: null,
  }
}

export async function salvarRascunhoPeca(
  supabase: Db,
  opts: {
    userId: string
    officeId: string
    id?: string | null
    tipoPeca: string
    titulo: string
    dados: DadosRascunhoPeca
  },
): Promise<{ data: RascunhoPecaResumo | null; error: string | null }> {
  const campos_faltando = contarCamposFaltandoPeca(opts.tipoPeca, opts.dados)
  const payload = {
    tipo_peca: opts.tipoPeca,
    titulo: opts.titulo.trim() || opts.tipoPeca,
    dados: opts.dados as unknown as Database['public']['Tables']['rascunhos_peca']['Insert']['dados'],
    campos_faltando,
    updated_at: new Date().toISOString(),
  }
  if (opts.id) {
    const { data, error } = await supabase
      .from('rascunhos_peca')
      .update(payload)
      .eq('id', opts.id)
      .eq('user_id', opts.userId)
      .select('id, tipo_peca, titulo, campos_faltando, updated_at, dados')
      .maybeSingle()
    if (error) return { data: null, error: error.message }
    if (!data) return { data: null, error: 'not_found' }
    return { data: rowToResumo(data), error: null }
  }
  const { data, error } = await supabase
    .from('rascunhos_peca')
    .insert({
      ...payload,
      user_id: opts.userId,
      office_id: opts.officeId,
    })
    .select('id, tipo_peca, titulo, campos_faltando, updated_at, dados')
    .single()
  if (error) return { data: null, error: error.message }
  return { data: rowToResumo(data), error: null }
}

export async function renomearRascunhoPeca(
  supabase: Db,
  opts: { userId: string; id: string; titulo: string },
): Promise<{ ok: boolean; error: string | null }> {
  const { error } = await supabase
    .from('rascunhos_peca')
    .update({
      titulo: opts.titulo.trim(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', opts.id)
    .eq('user_id', opts.userId)
  if (error) return { ok: false, error: error.message }
  return { ok: true, error: null }
}

export async function excluirRascunhoPeca(
  supabase: Db,
  opts: { userId: string; id: string },
): Promise<{ ok: boolean; error: string | null }> {
  const { error } = await supabase
    .from('rascunhos_peca')
    .delete()
    .eq('id', opts.id)
    .eq('user_id', opts.userId)
  if (error) return { ok: false, error: error.message }
  return { ok: true, error: null }
}

export async function contarRascunhosPecaUsuario(
  supabase: Db,
  userId: string,
): Promise<number> {
  const { count, error } = await supabase
    .from('rascunhos_peca')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
  if (error) return 0
  return count ?? 0
}