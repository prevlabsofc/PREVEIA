import 'server-only'

/**
 * Edição de cliente espelhando PATCH /api/clientes/[id].
 */

import { cpfDigitos } from '@/lib/clientes-cpf'
import { normalizeStatusToDb } from '@/lib/clients-schema'
import { asDbPatch } from '@/lib/supabase/as-db-patch'
import type { ChatAcoesSupabase } from '@/lib/chat-acoes/tipos'
import {
  cartaoDeLinhaCliente,
  type CartaoClienteChat,
} from '@/lib/chat-acoes/clientes/cartao'

const SELECT_EDIT =
  'id, name, cpf, phone, whatsapp, email, city, state, profession, notes, observacoes_relevantes, status, cep, address, rua, numero, bairro, zone' as const

export type CamposEditaveisCliente = {
  name?: string | null
  cpf?: string | null
  phone?: string | null
  whatsapp?: string | null
  email?: string | null
  city?: string | null
  state?: string | null
  profession?: string | null
  caso?: string | null
  cep?: string | null
  address?: string | null
  status?: string | null
}

export type SnapshotClienteEdit = Record<string, unknown>

export async function carregarClienteParaEdicao(
  supabase: ChatAcoesSupabase,
  id: string,
): Promise<Record<string, unknown> | null> {
  const { data, error } = await supabase
    .from('clients')
    .select(SELECT_EDIT)
    .eq('id', id)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return (data as Record<string, unknown> | null) ?? null
}

export function montarPatchCliente(
  campos: CamposEditaveisCliente,
): Record<string, unknown> {
  const patch: Record<string, unknown> = {}
  if (campos.name !== undefined) patch.name = String(campos.name || '').trim() || null
  if (campos.cpf !== undefined) {
    const dig = cpfDigitos(campos.cpf)
    patch.cpf = dig || null
  }
  if (campos.phone !== undefined) {
    patch.phone = String(campos.phone || '').trim() || null
  }
  if (campos.whatsapp !== undefined) {
    patch.whatsapp = String(campos.whatsapp || '').trim() || null
  }
  if (campos.email !== undefined) {
    patch.email = String(campos.email || '').trim() || null
  }
  if (campos.city !== undefined) {
    patch.city = String(campos.city || '').trim() || null
  }
  if (campos.state !== undefined) {
    patch.state = String(campos.state || '').trim().toUpperCase() || null
  }
  if (campos.profession !== undefined) {
    patch.profession = String(campos.profession || '').trim() || null
  }
  if (campos.caso !== undefined) {
    const caso = String(campos.caso || '').trim() || null
    patch.notes = caso
    patch.observacoes_relevantes = caso
  }
  if (campos.cep !== undefined) {
    patch.cep = String(campos.cep || '').trim() || null
  }
  if (campos.address !== undefined) {
    patch.address = String(campos.address || '').trim() || null
  }
  if (campos.status !== undefined) {
    patch.status = normalizeStatusToDb(campos.status)
  }
  return patch
}

export function snapshotDosCampos(
  row: Record<string, unknown>,
  patchKeys: string[],
): SnapshotClienteEdit {
  const snap: SnapshotClienteEdit = {}
  for (const k of patchKeys) {
    snap[k] = row[k] ?? null
  }
  return snap
}

export async function editarClienteChat(
  supabase: ChatAcoesSupabase,
  opts: { id: string; campos: CamposEditaveisCliente },
): Promise<
  | {
      ok: true
      cartao: CartaoClienteChat
      undoPayload: { id: string; snapshot: SnapshotClienteEdit }
    }
  | { ok: false; codigo: 'nao_encontrado' | 'validacao' | 'erro'; mensagem: string }
> {
  const patch = montarPatchCliente(opts.campos)
  if (Object.keys(patch).length === 0) {
    return {
      ok: false,
      codigo: 'validacao',
      mensagem: 'Nenhum campo para atualizar. Informe o que mudar (telefone, e-mail, caso…).',
    }
  }

  const atual = await carregarClienteParaEdicao(supabase, opts.id)
  if (!atual) {
    return {
      ok: false,
      codigo: 'nao_encontrado',
      mensagem: 'Cliente não encontrado.',
    }
  }

  const snap = snapshotDosCampos(atual, Object.keys(patch))

  const { error } = await supabase
    .from('clients')
    .update(asDbPatch<'clients'>(patch))
    .eq('id', opts.id)

  if (error) {
    return {
      ok: false,
      codigo: 'erro',
      mensagem: `Falha ao editar: ${error.message}`,
    }
  }

  const depois = await carregarClienteParaEdicao(supabase, opts.id)
  return {
    ok: true,
    cartao: cartaoDeLinhaCliente(depois || { ...atual, ...patch, id: opts.id }),
    undoPayload: { id: opts.id, snapshot: snap },
  }
}

export async function restaurarSnapshotCliente(
  supabase: ChatAcoesSupabase,
  id: string,
  snapshot: SnapshotClienteEdit,
): Promise<{ ok: true } | { ok: false; mensagem: string }> {
  const { error } = await supabase
    .from('clients')
    .update(asDbPatch<'clients'>(snapshot))
    .eq('id', id)
  if (error) return { ok: false, mensagem: error.message }
  return { ok: true }
}
