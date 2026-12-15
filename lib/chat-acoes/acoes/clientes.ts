import 'server-only'

/**
 * Ações de clientes pelo chat (F2-02, F2-03).
 * NÃO editar lib/chat-acoes/index.ts — só este arquivo + helpers em clientes/.
 */

import { z } from 'zod'
import type { ChatAcaoDefinicao } from '@/lib/chat-acoes/tipos'
import {
  buscarClientesChat,
} from '@/lib/chat-acoes/clientes/buscar'
import {
  cadastrarClienteChat,
  excluirClienteCadastrado,
} from '@/lib/chat-acoes/clientes/cadastrar'
import {
  editarClienteChat,
  restaurarSnapshotCliente,
  type SnapshotClienteEdit,
} from '@/lib/chat-acoes/clientes/editar'
import {
  textoCartaoCliente,
} from '@/lib/chat-acoes/clientes/cartao'

const schemaCadastrar = z.object({
  nome: z.string().min(1).describe('Nome completo do cliente'),
  cpf: z.string().optional().describe('CPF com ou sem máscara'),
  telefone: z.string().optional(),
  whatsapp: z.string().optional(),
  email: z.string().optional(),
  cidade: z.string().optional(),
  uf: z.string().optional(),
  caso: z
    .string()
    .optional()
    .describe('Benefício/caso (ex.: salário-maternidade rural)'),
  profissao: z.string().optional(),
  ignorar_homonimo: z
    .boolean()
    .optional()
    .describe('true se for outra pessoa com o mesmo nome'),
  /**
   * Quando o nome/CPF apareceu na conversa ou anexo e ainda não está cadastrado.
   * A IA deve perguntar “Quer adicionar <nome> aos seus clientes?” e só então
   * chamar esta ação com confirmado_nao_vinculado=true.
   */
  confirmado_nao_vinculado: z.boolean().optional(),
})

export const cadastrarCliente: ChatAcaoDefinicao<typeof schemaCadastrar> = {
  nome: 'cadastrar_cliente',
  descricao:
    'Cadastra um cliente no escritório (mesma lógica do app). Extraia de texto/anexos (RG, CNH, CNIS, comprovante): nome, CPF, nascimento, telefone, e-mail, endereço, estado civil, profissão, NIT/NB. Se vierem todos os dados → execute direto. Se faltar algo: UMA mensagem listando só o que falta + chips “Executar agora” / “Vou mandar mais”; se o usuário disser faz/gera/pode/cria/manda, cadastre com o que tiver (faltantes ficam vazios — NÃO invente). Verifica duplicados por CPF/nome; se existir, ofereça Atualizar o existente ou Criar mesmo assim (ignorar_homonimo). Sem cartão Confirmar — usa Desfazer 10 min. Dados de cliente não vão para logs nem memória da IA.',
  schema: schemaCadastrar,
  permissao: null,
  precisaConfirmacao: false,
  consomeCota: false,
  reversivel: true,
  resumoConfirmacao: (input) =>
    `Cadastrar cliente “${input.nome.trim()}”${input.caso ? ` (${input.caso})` : ''}?`,
  async handler(ctx, input) {
    const resultado = await cadastrarClienteChat(ctx.supabase, {
      userId: ctx.userId,
      officeId: ctx.officeId,
      dados: {
        name: input.nome,
        cpf: input.cpf,
        phone: input.telefone,
        whatsapp: input.whatsapp,
        email: input.email,
        city: input.cidade,
        state: input.uf,
        caso: input.caso,
        profession: input.profissao,
        ignorarHomonimo: Boolean(input.ignorar_homonimo),
      },
    })

    if (!resultado.ok) {
      const extra =
        resultado.duplicados && resultado.duplicados.length
          ? ` Cartões: ${resultado.duplicados.map((d) => textoCartaoCliente(d)).join(' | ')}`
          : ''
      return {
        ok: false,
        codigo:
          resultado.codigo === 'duplicado' ? 'validacao' : resultado.codigo,
        mensagem: `${resultado.mensagem}${extra}`,
      }
    }

    return {
      ok: true,
      mensagem: `Cliente cadastrado ✓ — ${textoCartaoCliente(resultado.cartao)}`,
      href: `/clientes/${resultado.id}`,
      hrefLabel: 'Abrir ficha',
      dados: {
        cartao: resultado.cartao,
        ui: 'cliente_cadastrado',
        nao_vinculado: Boolean(input.confirmado_nao_vinculado),
        chips: [
          {
            label: 'Gerar petição para este cliente',
            value: 'Gerar petição para este cliente',
            primary: true,
          },
          {
            label: 'Fazer contrato de honorários',
            value: 'Fazer contrato de honorários',
          },
        ],
      },
      undoPayload: { cliente_id: resultado.id },
    }
  },
  async desfazer(ctx, payload) {
    const id = String(payload.cliente_id || '')
    if (!id) {
      return { ok: false, codigo: 'erro', mensagem: 'Sem id para desfazer.' }
    }
    const r = await excluirClienteCadastrado(ctx.supabase, id)
    if (!r.ok) {
      return { ok: false, codigo: 'erro', mensagem: r.mensagem }
    }
    return {
      ok: true,
      mensagem: 'Cadastro desfeito — cliente removido.',
    }
  },
}

const schemaBuscar = z.object({
  nome: z.string().optional().describe('Trecho do nome'),
  cpf: z.string().optional().describe('CPF com ou sem máscara'),
  limite: z.number().optional().describe('Máximo de resultados (padrão 15)'),
})

export const buscarCliente: ChatAcaoDefinicao<typeof schemaBuscar> = {
  nome: 'buscar_cliente',
  descricao:
    'Busca clientes do escritório por nome (parcial) ou CPF. Use quando o usuário citar alguém ou pedir para achar um cadastro. Se houver várias pessoas, devolva todas para escolher.',
  schema: schemaBuscar,
  permissao: null,
  precisaConfirmacao: false,
  consomeCota: false,
  reversivel: false,
  async handler(ctx, input) {
    if (!(input.nome || '').trim() && !(input.cpf || '').trim()) {
      return {
        ok: false,
        codigo: 'validacao',
        mensagem: 'Informe nome ou CPF para buscar.',
      }
    }
    try {
      const clientes = await buscarClientesChat(ctx.supabase, {
        officeId: ctx.officeId,
        userId: ctx.userId,
        nome: input.nome,
        cpf: input.cpf,
        limite: input.limite,
      })
      if (!clientes.length) {
        return {
          ok: true,
          mensagem:
            'Nenhum cliente encontrado. Quer adicionar aos seus clientes? Se sim, use cadastrar_cliente.',
          dados: { clientes: [], ui: 'oferecer_cadastro' },
        }
      }
      const lista = clientes.map((c) => textoCartaoCliente(c)).join(' | ')
      return {
        ok: true,
        mensagem:
          clientes.length === 1
            ? `Encontrado: ${lista}`
            : `${clientes.length} clientes: ${lista}`,
        href: clientes.length === 1 ? `/clientes/${clientes[0].id}` : '/clientes',
        hrefLabel: clientes.length === 1 ? 'Abrir cliente' : 'Ver clientes',
        dados: {
          clientes,
          ui: clientes.length > 1 ? 'escolher_cliente' : 'confirmar_cliente',
        },
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'erro_busca'
      return { ok: false, codigo: 'erro', mensagem: msg }
    }
  },
}

const schemaVer = z.object({
  cliente_id: z.string().optional().describe('UUID do cliente'),
  nome: z.string().optional().describe('Nome se ainda não tiver o id'),
  cpf: z.string().optional(),
})

export const verCliente: ChatAcaoDefinicao<typeof schemaVer> = {
  nome: 'ver_cliente',
  descricao:
    'Mostra o cartão/detalhes de um cliente já cadastrado (por id, nome ou CPF). Preferir cliente_id quando já conhecido.',
  schema: schemaVer,
  permissao: null,
  precisaConfirmacao: false,
  consomeCota: false,
  reversivel: false,
  async handler(ctx, input) {
    try {
      const clientes = await buscarClientesChat(ctx.supabase, {
        officeId: ctx.officeId,
        userId: ctx.userId,
        id: input.cliente_id,
        nome: input.nome,
        cpf: input.cpf,
        limite: 10,
      })
      if (!clientes.length) {
        return {
          ok: false,
          codigo: 'nao_encontrado',
          mensagem:
            'Cliente não encontrado. Quer adicionar aos seus clientes com cadastrar_cliente?',
        }
      }
      if (clientes.length > 1 && !input.cliente_id) {
        return {
          ok: true,
          mensagem: `Vários clientes — escolha o id: ${clientes.map((c) => `${c.name} (${c.id.slice(0, 8)}…)`).join('; ')}`,
          dados: { clientes, ui: 'escolher_cliente' },
        }
      }
      const c = clientes[0]
      return {
        ok: true,
        mensagem: textoCartaoCliente(c),
        href: `/clientes/${c.id}`,
        hrefLabel: 'Abrir ficha',
        dados: { cartao: c, ui: 'ver_cliente' },
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'erro'
      return { ok: false, codigo: 'erro', mensagem: msg }
    }
  },
}

const schemaEditar = z.object({
  cliente_id: z.string().min(1).describe('UUID do cliente'),
  nome: z.string().optional(),
  cpf: z.string().optional(),
  telefone: z.string().optional(),
  whatsapp: z.string().optional(),
  email: z.string().optional(),
  cidade: z.string().optional(),
  uf: z.string().optional(),
  caso: z.string().optional().describe('Atualiza notes/observações do caso'),
  profissao: z.string().optional(),
  cep: z.string().optional(),
  endereco: z.string().optional(),
  status: z.string().optional().describe('active | archived'),
})

export const editarCliente: ChatAcaoDefinicao<typeof schemaEditar> = {
  nome: 'editar_cliente',
  descricao:
    'Altera dados de um cliente existente (telefone, e-mail, caso, endereço…). Informe cliente_id e só os campos a mudar. Exige confirmação. Reversível por 10 min.',
  schema: schemaEditar,
  permissao: null,
  precisaConfirmacao: true,
  consomeCota: false,
  reversivel: true,
  resumoConfirmacao: (input) => {
    const campos = Object.entries(input)
      .filter(([k, v]) => k !== 'cliente_id' && v != null && String(v).trim())
      .map(([k]) => k)
    return `Alterar cliente ${input.cliente_id.slice(0, 8)}… (${campos.join(', ') || 'sem campos'})?`
  },
  async handler(ctx, input) {
    const resultado = await editarClienteChat(ctx.supabase, {
      id: input.cliente_id,
      campos: {
        name: input.nome,
        cpf: input.cpf,
        phone: input.telefone,
        whatsapp: input.whatsapp,
        email: input.email,
        city: input.cidade,
        state: input.uf,
        caso: input.caso,
        profession: input.profissao,
        cep: input.cep,
        address: input.endereco,
        status: input.status,
      },
    })
    if (!resultado.ok) {
      return {
        ok: false,
        codigo: resultado.codigo,
        mensagem: resultado.mensagem,
      }
    }
    return {
      ok: true,
      mensagem: `Cliente atualizado ✓ — ${textoCartaoCliente(resultado.cartao)}`,
      href: `/clientes/${resultado.cartao.id}`,
      hrefLabel: 'Abrir cliente',
      dados: { cartao: resultado.cartao, ui: 'cliente_editado' },
      undoPayload: resultado.undoPayload,
    }
  },
  async desfazer(ctx, payload) {
    const id = String(payload.id || '')
    const snapshot = payload.snapshot
    if (!id || !snapshot || typeof snapshot !== 'object') {
      return { ok: false, codigo: 'erro', mensagem: 'Snapshot inválido.' }
    }
    const r = await restaurarSnapshotCliente(
      ctx.supabase,
      id,
      snapshot as SnapshotClienteEdit,
    )
    if (!r.ok) return { ok: false, codigo: 'erro', mensagem: r.mensagem }
    return { ok: true, mensagem: 'Edição desfeita — dados anteriores restaurados.' }
  },
}

export const ACOES_CLIENTES: ChatAcaoDefinicao[] = [
  cadastrarCliente,
  buscarCliente,
  verCliente,
  editarCliente,
]
