import 'server-only'

/**
 * Cadastro de cliente espelhando POST /api/clientes.
 */

import { cpfDigitos } from '@/lib/clientes-cpf'
import { buscarClientePorCpfNoEscritorio } from '@/lib/clientes-mesclar'
import { normalizeStatusToDb } from '@/lib/clients-schema'
import type { ChatAcoesSupabase } from '@/lib/chat-acoes/tipos'
import {
  cartaoDeLinhaCliente,
  type CartaoClienteChat,
} from '@/lib/chat-acoes/clientes/cartao'
import { encontrarDuplicadosCliente } from '@/lib/chat-acoes/clientes/buscar'

const SELECT_APOS_INSERT =
  'id, name, cpf, phone, whatsapp, email, city, state, profession, notes, observacoes_relevantes' as const

export type DadosCadastroClienteChat = {
  name: string
  cpf?: string | null
  phone?: string | null
  whatsapp?: string | null
  email?: string | null
  city?: string | null
  state?: string | null
  /** Benefício / descrição do caso. */
  caso?: string | null
  profession?: string | null
  /** Força cadastro mesmo com homônimo (CPF diferente). */
  ignorarHomonimo?: boolean
}

export type ResultadoCadastroCliente =
  | {
      ok: true
      cartao: CartaoClienteChat
      id: string
    }
  | {
      ok: false
      codigo: 'duplicado' | 'validacao' | 'erro'
      mensagem: string
      duplicados?: CartaoClienteChat[]
    }

/**
 * Obrigatório duro: só o nome.
 * Demais campos são sugeridos à IA (uma pergunta); com «faz» ficam vazios.
 */
export function camposFaltandoCadastro(
  d: Partial<DadosCadastroClienteChat>,
): string[] {
  const faltam: string[] = []
  if (!(d.name || '').trim()) faltam.push('nome')
  return faltam
}

/** Campos recomendados (não bloqueiam o insert). */
export function camposRecomendadosCadastro(
  d: Partial<DadosCadastroClienteChat>,
): string[] {
  const sugeridos: string[] = []
  if (!(d.cpf || '').trim()) sugeridos.push('CPF')
  const contato =
    (d.phone || '').trim() ||
    (d.whatsapp || '').trim() ||
    (d.email || '').trim()
  if (!contato) sugeridos.push('contato (telefone, WhatsApp ou e-mail)')
  if (!(d.caso || '').trim()) sugeridos.push('benefício/caso')
  return sugeridos
}

export async function cadastrarClienteChat(
  supabase: ChatAcoesSupabase,
  opts: {
    userId: string
    officeId: string | null
    dados: DadosCadastroClienteChat
  },
): Promise<ResultadoCadastroCliente> {
  const nome = opts.dados.name.trim()
  const faltam = camposFaltandoCadastro(opts.dados)
  if (faltam.length) {
    return {
      ok: false,
      codigo: 'validacao',
      mensagem: `Faltam dados para cadastrar: ${faltam.join(', ')}. Pergunte de forma curta.`,
    }
  }

  const cpfNorm = cpfDigitos(opts.dados.cpf)
  if (cpfNorm && cpfNorm.length !== 11) {
    return {
      ok: false,
      codigo: 'validacao',
      mensagem: 'CPF inválido — informe os 11 dígitos.',
    }
  }

  if (cpfNorm) {
    try {
      const existente = await buscarClientePorCpfNoEscritorio(supabase, {
        cpf: cpfNorm,
        officeId: opts.officeId,
        lawyerId: opts.userId,
      })
      if (existente) {
        return {
          ok: false,
          codigo: 'duplicado',
          mensagem: `Já existe cliente com este CPF: ${existente.name || 'sem nome'}. Use buscar_cliente ou ver_cliente.`,
          duplicados: [
            cartaoDeLinhaCliente({
              id: existente.id,
              name: existente.name,
              cpf: existente.cpf,
            }),
          ],
        }
      }
    } catch {
      /* constraint no insert cobre */
    }
  }

  const duplicados = await encontrarDuplicadosCliente(supabase, {
    officeId: opts.officeId,
    userId: opts.userId,
    nome,
    cpf: cpfNorm || null,
  })

  if (duplicados.length && !opts.dados.ignorarHomonimo) {
    return {
      ok: false,
      codigo: 'duplicado',
      mensagem: `Há cliente com nome parecido (${duplicados.map((d) => d.name).join(', ')}). Se for outra pessoa, chame de novo com ignorar_homonimo=true; se for a mesma, use ver_cliente.`,
      duplicados,
    }
  }

  const caso = (opts.dados.caso || '').trim()
  const payload = {
    name: nome,
    cpf: cpfNorm || null,
    phone: (opts.dados.phone || '').trim() || null,
    whatsapp: (opts.dados.whatsapp || '').trim() || null,
    email: (opts.dados.email || '').trim() || null,
    city: (opts.dados.city || '').trim() || null,
    state: (opts.dados.state || '').trim().toUpperCase() || null,
    profession: (opts.dados.profession || '').trim() || null,
    notes: caso || null,
    observacoes_relevantes: caso || null,
    lawyer_id: opts.userId,
    status: normalizeStatusToDb('active'),
    office_id: opts.officeId,
  }

  const { data, error } = await supabase
    .from('clients')
    .insert(payload)
    .select(SELECT_APOS_INSERT)
    .maybeSingle()

  if (error) {
    if (/unique|duplicate|clients_office_cpf/i.test(error.message)) {
      return {
        ok: false,
        codigo: 'duplicado',
        mensagem: 'Já existe um cliente com este CPF neste escritório.',
        duplicados,
      }
    }
    return {
      ok: false,
      codigo: 'erro',
      mensagem: `Não foi possível cadastrar: ${error.message}`,
    }
  }

  if (!data?.id) {
    return {
      ok: false,
      codigo: 'erro',
      mensagem: 'Cadastro sem retorno de id.',
    }
  }

  return {
    ok: true,
    id: String(data.id),
    cartao: cartaoDeLinhaCliente(data as Record<string, unknown>),
  }
}

export async function excluirClienteCadastrado(
  supabase: ChatAcoesSupabase,
  clienteId: string,
): Promise<{ ok: true } | { ok: false; mensagem: string }> {
  const { error } = await supabase.from('clients').delete().eq('id', clienteId)
  if (error) return { ok: false, mensagem: error.message }
  return { ok: true }
}
