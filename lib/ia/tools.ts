/**
 * Ferramentas da IA Geral (tool calling) — definições Anthropic + execução
 * no escopo do escritório e permissões do usuário.
 */

import type Anthropic from '@anthropic-ai/sdk'
import type { SupabaseClient } from '@supabase/supabase-js'
import { cpfDigitos, cpfMascarado } from '@/lib/clientes-cpf'
import { carregarMembrosEscritorio } from '@/lib/equipe'
import { listarModelosEscritorio } from '@/lib/modelos/repositorio'
import { MODELOS_PADRAO } from '@/lib/modelos/padrao'
import { listarModelosPessoais } from '@/lib/modelos-pessoais'
import { encontrarAgentePorKey } from '@/lib/ia/detectar-agente'
import type { AcessoDoUsuario } from '@/lib/permissions/sessao'

export type ToolCtx = {
  supabase: SupabaseClient
  userId: string
  acesso: AcessoDoUsuario
  /** Memória da conversa atual (ids escolhidos, etc.). */
  memoria?: {
    clienteId?: string | null
    clienteNome?: string | null
    documentoIds?: string[]
  }
}

export type ClienteToolCard = {
  id: string
  name: string
  cpfMascarado: string
  cidade?: string | null
  uf?: string | null
  peticoesCount: number
}

export type DocumentoToolCard = {
  id: string
  title: string
  agentType: string | null
  tipoLabel: string
  createdAt: string
  autorNome: string | null
  clientId: string | null
  clientName: string | null
  temPdf: boolean
  temContent: boolean
}

export const IA_TOOLS: Anthropic.Tool[] = [
  {
    name: 'buscar_clientes',
    description:
      'Busca clientes do escritório por nome (parcial) ou CPF. Use quando o usuário mencionar um cliente ou pedir petições de alguém. Se houver várias pessoas com o mesmo nome, devolva todas para o usuário escolher.',
    input_schema: {
      type: 'object',
      properties: {
        nome: { type: 'string', description: 'Trecho do nome (ex.: Ana)' },
        cpf: { type: 'string', description: 'CPF com ou sem máscara' },
      },
    },
  },
  {
    name: 'buscar_documentos',
    description:
      'Lista petições/documentos do escritório filtrando por cliente (id ou nome), tipo/agente e período. Use após identificar o cliente.',
    input_schema: {
      type: 'object',
      properties: {
        cliente_id: { type: 'string' },
        cliente_nome: { type: 'string' },
        tipo: { type: 'string', description: 'agent_type ou palavra-chave (ex.: salario-maternidade)' },
        limite: { type: 'number', description: 'Máximo de resultados (padrão 10, máx 30)' },
        desde: { type: 'string', description: 'ISO date início (opcional)' },
        ate: { type: 'string', description: 'ISO date fim (opcional)' },
      },
    },
  },
  {
    name: 'abrir_documento',
    description:
      'Abre um documento pelo id e devolve metadados + trecho do conteúdo (sem PDF binário).',
    input_schema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'UUID do documento' },
      },
      required: ['id'],
    },
  },
  {
    name: 'criar_peticao',
    description:
      'Inicia a criação de uma petição com um agente e dados já extraídos. Não gera o texto final sozinho — sinaliza a UI para abrir o fluxo de formulário/caixinhas com prefill.',
    input_schema: {
      type: 'object',
      properties: {
        agente: {
          type: 'string',
          description: 'Chave do agente (ex.: salario-maternidade-rural)',
        },
        dados: {
          type: 'object',
          description: 'Campos já conhecidos (nome, cpf, datas, município, etc.)',
          additionalProperties: { type: 'string' },
        },
        cliente_id: { type: 'string', description: 'Se já confirmado o cliente cadastrado' },
        pedir_confirmacao_cliente: {
          type: 'boolean',
          description: 'true se houver cliente similar e ainda não confirmado',
        },
      },
      required: ['agente'],
    },
  },
  {
    name: 'editar_documento',
    description:
      'Solicita edição de um documento existente (por id) com instruções em linguagem natural. A UI confirma antes de gerar versão nova; a original permanece salva.',
    input_schema: {
      type: 'object',
      properties: {
        documento_id: { type: 'string' },
        instrucoes: { type: 'string' },
      },
      required: ['instrucoes'],
    },
  },
  {
    name: 'listar_modelos',
    description:
      'Lista modelos de documento: pessoais (clonados do advogado), do escritório e padrões do sistema. Use quando o usuário pedir “usar meu modelo”, “meus modelos” ou listar templates.',
    input_schema: {
      type: 'object',
      properties: {
        tipo: { type: 'string', description: 'Filtro opcional: peticao, contrato, procuracao, pessoal' },
      },
    },
  },
  {
    name: 'usar_modelo_pessoal',
    description:
      'Sinaliza a UI para usar um modelo pessoal já clonado (ou abrir o fluxo de upload “usar meu modelo”). Não gera o DOCX sozinho.',
    input_schema: {
      type: 'object',
      properties: {
        modelo_id: { type: 'string', description: 'UUID do modelo pessoal, se já conhecido' },
        abrir_upload: {
          type: 'boolean',
          description: 'true para pedir upload/clonagem de um novo modelo do advogado',
        },
      },
    },
  },
]

async function memberIds(ctx: ToolCtx): Promise<string[]> {
  const membros = await carregarMembrosEscritorio(
    ctx.supabase,
    ctx.userId,
    ctx.acesso.officeId ? [ctx.acesso.officeId] : null,
  )
  const ids = membros.map((m) => m.id)
  if (!ids.includes(ctx.userId)) ids.push(ctx.userId)
  return ids
}

export async function executarTool(
  name: string,
  input: Record<string, unknown>,
  ctx: ToolCtx,
): Promise<unknown> {
  switch (name) {
    case 'buscar_clientes':
      return buscarClientes(ctx, input)
    case 'buscar_documentos':
      return buscarDocumentos(ctx, input)
    case 'abrir_documento':
      return abrirDocumento(ctx, String(input.id || ''))
    case 'criar_peticao':
      return criarPeticaoHint(input)
    case 'editar_documento':
      return editarDocumentoHint(ctx, input)
    case 'listar_modelos':
      return listarModelos(ctx, input)
    case 'usar_modelo_pessoal':
      return usarModeloPessoalHint(ctx, input)
    default:
      return { error: `Ferramenta desconhecida: ${name}` }
  }
}

async function buscarClientes(ctx: ToolCtx, input: Record<string, unknown>) {
  const ids = await memberIds(ctx)
  const nome = String(input.nome || '').trim()
  const cpf = cpfDigitos(input.cpf)

  let q = ctx.supabase
    .from('clients')
    .select('id, name, cpf, city, state, address, lawyer_id')
    .in('lawyer_id', ids)
    .order('name')
    .limit(40)

  if (cpf.length >= 3) {
    // Filtra no JS — CPF pode estar mascarado/formatado no banco
    const { data, error } = await q
    if (error) return { error: error.message, ui: null, clientes: [] }
    const filtrados = (data || []).filter((c) => cpfDigitos(c.cpf).includes(cpf) || cpfDigitos(c.cpf) === cpf)
    return montarClientesComContagem(ctx, filtrados.slice(0, 15), ids)
  }

  if (nome) {
    q = q.ilike('name', `%${nome}%`)
  }

  const { data, error } = await q
  if (error) return { error: error.message, ui: null, clientes: [] }
  return montarClientesComContagem(ctx, data || [], ids)
}

async function montarClientesComContagem(
  ctx: ToolCtx,
  rows: Array<Record<string, unknown>>,
  memberLawyerIds: string[],
) {
  const clientIds = rows.map((r) => String(r.id))
  const counts = new Map<string, number>()
  if (clientIds.length) {
    const { data: docs } = await ctx.supabase
      .from('documents')
      .select('client_id')
      .in('client_id', clientIds)
      .in('lawyer_id', memberLawyerIds)
    for (const d of docs || []) {
      const cid = String(d.client_id || '')
      if (!cid) continue
      counts.set(cid, (counts.get(cid) || 0) + 1)
    }
  }

  const clientes: ClienteToolCard[] = rows.map((r) => ({
    id: String(r.id),
    name: String(r.name || 'Sem nome'),
    cpfMascarado: cpfMascarado(r.cpf),
    cidade: (r.city as string) || extrairCidade(r.address as string) || null,
    uf: (r.state as string) || null,
    peticoesCount: counts.get(String(r.id)) || 0,
  }))

  return {
    total: clientes.length,
    clientes,
    ui: clientes.length > 1 ? 'escolher_cliente' : clientes.length === 1 ? 'confirmar_cliente' : null,
    prompt:
      clientes.length > 1
        ? 'Encontrei mais de uma pessoa com esse nome. Qual delas?'
        : clientes.length === 1
          ? `É ${clientes[0].name} já cadastrada (CPF ${clientes[0].cpfMascarado})?`
          : 'Nenhum cliente encontrado com esses critérios.',
  }
}

function extrairCidade(address?: string | null): string | null {
  if (!address) return null
  const m = address.match(/([A-Za-zÀ-ÿ\s]+)\s*\/\s*([A-Z]{2})\b/)
  return m?.[1]?.trim() || null
}

async function buscarDocumentos(ctx: ToolCtx, input: Record<string, unknown>) {
  const ids = await memberIds(ctx)
  const limite = Math.min(Math.max(Number(input.limite) || 10, 1), 30)
  let clienteId = String(input.cliente_id || ctx.memoria?.clienteId || '').trim() || null
  const clienteNome = String(input.cliente_nome || ctx.memoria?.clienteNome || '').trim()
  const tipo = String(input.tipo || '').trim().toLowerCase()

  if (!clienteId && clienteNome) {
    const { data: cli } = await ctx.supabase
      .from('clients')
      .select('id, name')
      .in('lawyer_id', ids)
      .ilike('name', `%${clienteNome}%`)
      .limit(5)
    if ((cli || []).length === 1) {
      clienteId = String(cli![0].id)
    } else if ((cli || []).length > 1) {
      return {
        precisaEscolherCliente: true,
        ...await montarClientesComContagem(ctx, cli || [], ids),
      }
    }
  }

  let q = ctx.supabase
    .from('documents')
    .select(
      'id, title, type, agent_type, client_id, client_name, created_at, lawyer_id, file_url, content',
    )
    .in('lawyer_id', ids)
    .order('created_at', { ascending: false })
    .limit(limite * 3)

  if (clienteId) q = q.eq('client_id', clienteId)
  if (input.desde) q = q.gte('created_at', String(input.desde))
  if (input.ate) q = q.lte('created_at', String(input.ate))

  const { data, error } = await q
  if (error) return { error: error.message, documentos: [] }

  const lawyers = new Map<string, string>()
  const lawyerIds = Array.from(new Set((data || []).map((d) => String(d.lawyer_id || ''))))
  if (lawyerIds.length) {
    const { data: laws } = await ctx.supabase.from('lawyers').select('id, name').in('id', lawyerIds)
    for (const l of laws || []) lawyers.set(String(l.id), String(l.name || ''))
  }

  let rows = data || []
  if (tipo) {
    rows = rows.filter((d) => {
      const blob = `${d.agent_type || ''} ${d.type || ''} ${d.title || ''}`.toLowerCase()
      return blob.includes(tipo)
    })
  }
  if (!clienteId && clienteNome) {
    const n = clienteNome.toLowerCase()
    rows = rows.filter((d) => String(d.client_name || '').toLowerCase().includes(n))
  }

  rows = rows.slice(0, limite)

  const documentos: DocumentoToolCard[] = rows.map((d) => ({
    id: String(d.id),
    title: String(d.title || d.agent_type || d.type || 'Documento'),
    agentType: d.agent_type ? String(d.agent_type) : null,
    tipoLabel: String(d.agent_type || d.type || 'Petição'),
    createdAt: String(d.created_at),
    autorNome: lawyers.get(String(d.lawyer_id)) || null,
    clientId: d.client_id ? String(d.client_id) : null,
    clientName: d.client_name ? String(d.client_name) : null,
    temPdf: Boolean(d.file_url),
    temContent: Boolean(d.content),
  }))

  const nomeResolvido =
    clienteNome ||
    documentos.find((d) => d.clientName)?.clientName ||
    null

  return {
    total: documentos.length,
    clienteId,
    clienteNome: nomeResolvido,
    documentos,
    ui: documentos.length ? 'listar_documentos' : null,
    prompt: documentos.length
      ? `Encontrei ${documentos.length} documento(s). Qual deseja abrir ou baixar?`
      : 'Nenhum documento encontrado com esses filtros.',
  }
}

async function abrirDocumento(ctx: ToolCtx, id: string) {
  if (!id) return { error: 'id obrigatório' }
  const ids = await memberIds(ctx)
  const { data, error } = await ctx.supabase
    .from('documents')
    .select(
      'id, title, type, agent_type, client_id, client_name, created_at, lawyer_id, file_url, content, form_data',
    )
    .eq('id', id)
    .in('lawyer_id', ids)
    .maybeSingle()

  if (error) return { error: error.message }
  if (!data) return { error: 'Documento não encontrado ou sem permissão' }

  const content = String(data.content || '')
  return {
    ui: 'documento_aberto',
    documento: {
      id: data.id,
      title: data.title || data.agent_type || 'Documento',
      agentType: data.agent_type,
      clientId: data.client_id,
      clientName: data.client_name,
      createdAt: data.created_at,
      fileUrl: data.file_url,
      trecho: content.slice(0, 2500),
      tamanhoConteudo: content.length,
      temContent: content.length > 0,
      formData: data.form_data || null,
    },
  }
}

function criarPeticaoHint(input: Record<string, unknown>) {
  const agenteKey = String(input.agente || '').trim()
  const agente = encontrarAgentePorKey(agenteKey)
  const dados =
    input.dados && typeof input.dados === 'object'
      ? (input.dados as Record<string, string>)
      : {}

  return {
    ui: 'criar_peticao',
    agente: agente || { agentKey: agenteKey, agentNome: agenteKey, grupoId: 0, grupoLabel: '', confianca: 'baixa' },
    dados,
    cliente_id: input.cliente_id ? String(input.cliente_id) : null,
    pedir_confirmacao_cliente: Boolean(input.pedir_confirmacao_cliente),
    prompt: agente
      ? `Vou abrir o formulário de ${agente.agentNome} com os dados já extraídos. Confirme ou complete o que faltar.`
      : `Agente “${agenteKey}” — abra o fluxo de petição e complete os dados.`,
  }
}

async function editarDocumentoHint(ctx: ToolCtx, input: Record<string, unknown>) {
  const docId = String(input.documento_id || '').trim()
  const instrucoes = String(input.instrucoes || '').trim()
  let docMeta = null
  if (docId) {
    const aberto = await abrirDocumento(ctx, docId)
    if ('documento' in aberto) docMeta = aberto.documento
  }
  return {
    ui: 'editar_documento',
    documento_id: docId || null,
    instrucoes,
    documento: docMeta,
    prompt:
      'Confirme as instruções de edição. A versão original permanece salva; só depois da confirmação geramos a nova.',
  }
}

async function listarModelos(ctx: ToolCtx, input: Record<string, unknown>) {
  const tipo = String(input.tipo || '').trim().toLowerCase()
  const { data } = await listarModelosEscritorio(ctx.supabase, ctx.userId)
  const { data: pessoais } = await listarModelosPessoais(ctx.supabase, {
    lawyerId: ctx.userId,
    officeId: ctx.acesso.officeId,
    incluirEscritorio: true,
  })
  const meus = (pessoais || [])
    .filter((m) => m.status === 'aprovado')
    .map((m) => ({
      id: m.id,
      nome: m.nome,
      tipo: 'peticao',
      origem: `pessoal · Modelo de ${m.autor_nome || 'advogado'}`,
    }))
  const proprios = (data || []).map((m) => ({
    id: m.id,
    nome: m.nome,
    tipo: m.tipo,
    origem: 'escritorio' as const,
  }))
  const padrao = MODELOS_PADRAO.map((m) => ({
    id: `padrao:${m.id}`,
    nome: m.nome,
    tipo: m.tipo,
    origem: 'sistema' as const,
  }))
  let modelos = [...meus, ...proprios, ...padrao]
  if (tipo === 'pessoal' || tipo === 'meus') {
    modelos = meus
  } else if (tipo) {
    modelos = modelos.filter((m) => String(m.tipo).toLowerCase().includes(tipo) || String(m.origem).includes(tipo))
  }
  return {
    total: modelos.length,
    modelos: modelos.slice(0, 40),
    ui: 'listar_modelos',
    prompt: modelos.length ? 'Modelos disponíveis (inclui Meus modelos):' : 'Nenhum modelo encontrado.',
  }
}

async function usarModeloPessoalHint(ctx: ToolCtx, input: Record<string, unknown>) {
  const modeloId = String(input.modelo_id || '').trim()
  const abrirUpload = Boolean(input.abrir_upload) || !modeloId
  let modeloMeta: { id: string; nome: string; autorNome?: string | null } | null = null
  if (modeloId) {
    const { data } = await listarModelosPessoais(ctx.supabase, {
      lawyerId: ctx.userId,
      officeId: ctx.acesso.officeId,
    })
    const m = (data || []).find((x) => x.id === modeloId)
    if (m) modeloMeta = { id: m.id, nome: m.nome, autorNome: m.autor_nome }
  }
  return {
    ui: 'usar_modelo_pessoal',
    modelo_id: modeloId || null,
    modelo: modeloMeta,
    abrir_upload: abrirUpload,
    prompt: abrirUpload
      ? 'Envie seu modelo em Word (.docx) — ou PDF com aviso de fidelidade — para clonar exatamente.'
      : `Usar “${modeloMeta?.nome || 'modelo pessoal'}”. Abra o preenchimento das variáveis.`,
  }
}
