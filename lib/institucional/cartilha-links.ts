/**
 * Links públicos temporários de cartilhas (30 dias, sem PII).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { asRows } from '@/lib/supabase/as-db-patch'
import type { Database } from '@/lib/supabase/database.types'
import { rowCartilhaLink, rowConteudoInstitucional } from '@/lib/institucional/mappers'
import type {
  CartilhaLinkPublico,
  ConteudoInstitucional,
} from '@/lib/institucional/tipos'

type Client = SupabaseClient<Database>

const DIAS_EXPIRACAO = 30

function gerarToken(): string {
  const bytes = new Uint8Array(24)
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes)
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256)
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export async function criarLinkPublicoCartilha(
  supabase: Client,
  opts: { conteudoId: string; createdBy: string },
): Promise<CartilhaLinkPublico> {
  const token = gerarToken()
  const expira = new Date()
  expira.setDate(expira.getDate() + DIAS_EXPIRACAO)

  const { data, error } = await supabase
    .from('cartilha_links_publicos')
    .insert({
      token,
      conteudo_id: opts.conteudoId,
      expira_em: expira.toISOString(),
      created_by: opts.createdBy,
    })
    .select('*')
    .single()

  if (error || !data) {
    throw new Error(error?.message || 'falha_ao_criar_link')
  }
  return rowCartilhaLink(data as Record<string, unknown>)
}

export async function obterCartilhaPorToken(
  supabase: Client,
  token: string,
): Promise<{
  link: CartilhaLinkPublico
  conteudo: ConteudoInstitucional
} | null> {
  const { data: linkRow, error } = await supabase
    .from('cartilha_links_publicos')
    .select('*')
    .eq('token', token)
    .maybeSingle()

  if (error || !linkRow) return null
  const link = rowCartilhaLink(linkRow as Record<string, unknown>)
  if (new Date(link.expira_em).getTime() < Date.now()) return null

  const { data: contRow } = await supabase
    .from('conteudo_institucional')
    .select('*')
    .eq('id', link.conteudo_id)
    .eq('tipo', 'cartilha')
    .eq('ativo', true)
    .maybeSingle()

  if (!contRow) return null
  return {
    link,
    conteudo: rowConteudoInstitucional(contRow as Record<string, unknown>),
  }
}

export function urlPublicaCartilha(token: string, origin?: string): string {
  const base =
    origin ||
    (typeof window !== 'undefined' ? window.location.origin : '') ||
    process.env.NEXT_PUBLIC_APP_URL ||
    ''
  return `${base.replace(/\/$/, '')}/cartilha/${token}`
}

export async function listarLinksAtivosCartilha(
  supabase: Client,
  conteudoId: string,
): Promise<CartilhaLinkPublico[]> {
  const { data, error } = await supabase
    .from('cartilha_links_publicos')
    .select('*')
    .eq('conteudo_id', conteudoId)
    .gt('expira_em', new Date().toISOString())
    .order('created_at', { ascending: false })
    .limit(20)
  if (error) throw new Error(error.message)
  return asRows<Record<string, unknown>[]>(data).map(rowCartilhaLink)
}
