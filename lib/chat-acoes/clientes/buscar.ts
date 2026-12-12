import 'server-only'

/**
 * Busca de clientes no escopo do escritório (RLS do usuário).
 */

import {
  clienteCasaComBusca,
  normalizarBuscaTexto,
} from '@/lib/cliente-combobox'
import { cpfDigitos } from '@/lib/clientes-cpf'
import type { ChatAcoesSupabase } from '@/lib/chat-acoes/tipos'
import {
  cartaoDeLinhaCliente,
  type CartaoClienteChat,
} from '@/lib/chat-acoes/clientes/cartao'

const SELECT_BUSCA =
  'id, name, cpf, phone, whatsapp, email, city, state, profession, notes, observacoes_relevantes, status, office_id, lawyer_id, created_at' as const

export type ClienteLinhaChat = Record<string, unknown> & {
  id: string
  name?: string | null
  cpf?: string | null
}

async function carregarBase(
  supabase: ChatAcoesSupabase,
  opts: { officeId: string | null; userId: string; limite?: number },
): Promise<ClienteLinhaChat[]> {
  let q = supabase
    .from('clients')
    .select(SELECT_BUSCA)
    .order('name', { ascending: true })
    .limit(opts.limite ?? 800)

  if (opts.officeId) q = q.eq('office_id', opts.officeId)
  else q = q.eq('lawyer_id', opts.userId)

  const { data, error } = await q
  if (error) throw new Error(error.message)
  return ((data || []) as ClienteLinhaChat[]).filter((c) => {
    const st = String(c.status || '').toLowerCase()
    return st !== 'archived' && st !== 'arquivado'
  })
}

export async function buscarClientesChat(
  supabase: ChatAcoesSupabase,
  opts: {
    officeId: string | null
    userId: string
    nome?: string | null
    cpf?: string | null
    id?: string | null
    limite?: number
  },
): Promise<CartaoClienteChat[]> {
  const id = (opts.id || '').trim()
  if (id) {
    const { data, error } = await supabase
      .from('clients')
      .select(SELECT_BUSCA)
      .eq('id', id)
      .maybeSingle()
    if (error) throw new Error(error.message)
    if (!data) return []
    return [cartaoDeLinhaCliente(data as Record<string, unknown>)]
  }

  const linhas = await carregarBase(supabase, opts)
  const nome = (opts.nome || '').trim()
  const cpf = cpfDigitos(opts.cpf)
  const q = nome || cpf

  let filtradas = linhas
  if (q) {
    filtradas = linhas.filter((c) => {
      if (cpf && cpfDigitos(c.cpf) === cpf) return true
      if (nome) return clienteCasaComBusca(c, nome)
      return clienteCasaComBusca(c, q)
    })
  }

  filtradas.sort((a, b) =>
    normalizarBuscaTexto(a.name || '').localeCompare(
      normalizarBuscaTexto(b.name || ''),
      'pt-BR',
    ),
  )

  const lim = Math.min(Math.max(opts.limite ?? 15, 1), 40)
  return filtradas.slice(0, lim).map((r) => cartaoDeLinhaCliente(r))
}

/** Duplicados por CPF completo ou nome muito parecido. */
export async function encontrarDuplicadosCliente(
  supabase: ChatAcoesSupabase,
  opts: {
    officeId: string | null
    userId: string
    nome: string
    cpf?: string | null
    excluirId?: string | null
  },
): Promise<CartaoClienteChat[]> {
  const linhas = await carregarBase(supabase, { ...opts, limite: 2000 })
  const dig = cpfDigitos(opts.cpf)
  const nomeNorm = normalizarBuscaTexto(opts.nome)
  const hits: ClienteLinhaChat[] = []

  for (const c of linhas) {
    if (opts.excluirId && c.id === opts.excluirId) continue
    const cpfOk = dig && cpfDigitos(c.cpf) === dig
    const nomeOk =
      nomeNorm.length >= 3 &&
      normalizarBuscaTexto(c.name || '') === nomeNorm
    if (cpfOk || nomeOk) hits.push(c)
  }

  return hits.map((r) => cartaoDeLinhaCliente(r))
}
