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
import { listarModelosPessoais, obterModeloPessoal } from '@/lib/modelos-pessoais'
import { encontrarAgentePorKey } from '@/lib/ia/detectar-agente'
import type { AcessoDoUsuario } from '@/lib/permissions/sessao'
import {
  buscarModeloPessoalPorNome,
  carregarClienteEscritorio,
  clonarAnexoComoModeloPessoal,
  escolherAnexoParaClonar,
  montarPayloadPreencher,
  valoresDeClienteParaVariaveis,
  type AnexoMemoria,
} from '@/lib/ia/modelo-pessoal-chat'
import { AVISO_PDF_FIDELIDADE } from '@/lib/modelos-pessoais/client'
import {
  aprenderComModeloPessoal,
  listarModelosNaMemoria,
} from '@/lib/ia/memoria'
import { detectaPedidoAvaliacao, type ModoAvaliacao } from '@/lib/ia/avaliacao-peca'

export type ToolCtx = {
  supabase: SupabaseClient
  userId: string
  acesso: AcessoDoUsuario
  /** Memória da conversa atual (ids escolhidos, etc.). */
  memoria?: {
    clienteId?: string | null
    clienteNome?: string | null
    documentoIds?: string[]
    anexos?: AnexoMemoria[]
    modeloPessoalId?: string | null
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
      'Solicita edição de um documento existente (por id) com instruções em linguagem natural. A UI abre o painel lateral com prévia ao vivo (ops por parágrafo). Conta 1 mensagem de cota; a original permanece até o advogado Aceitar.',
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
      'Lista modelos de documento: pessoais (clonados do advogado), do escritório e padrões do sistema. Use quando o usuário pedir “usar meu modelo”, “meus modelos”, “modelo de procuração” ou listar templates. Passe busca/nome para achar por título.',
    input_schema: {
      type: 'object',
      properties: {
        tipo: { type: 'string', description: 'Filtro opcional: peticao, contrato, procuracao, pessoal' },
        busca: {
          type: 'string',
          description: 'Trecho do nome (ex.: procuração, contrato de honorários)',
        },
      },
    },
  },
  {
    name: 'clonar_modelo_pessoal',
    description:
      'Clona um DOCX/PDF anexado no chat, salva em Meus modelos (privado, com autoria) e abre o card de campos para outro cliente. Use quando o usuário anexar um modelo e pedir clonar/reaproveitar/fazer para outro cliente. Se for PDF, avisa que a cópia fiel é só a partir de DOCX.',
    input_schema: {
      type: 'object',
      properties: {
        anexo_path: {
          type: 'string',
          description: 'Path do anexo no storage (se conhecido). Senão usa o último DOCX/PDF da memória.',
        },
        nome_arquivo: { type: 'string', description: 'Nome do arquivo anexado' },
        nome_modelo: { type: 'string', description: 'Nome para salvar em Meus modelos' },
        cliente_id: { type: 'string', description: 'Se já souber o cliente destino' },
        valores: {
          type: 'object',
          description: 'Campos já extraídos do texto livre (chave → valor)',
          additionalProperties: { type: 'string' },
        },
      },
    },
  },
  {
    name: 'usar_modelo_pessoal',
    description:
      'Usa um modelo pessoal já salvo em Meus modelos (por id ou nome) e abre o card com caixinhas dos campos detectados. Prefira esta ferramenta para frases como “usa meu modelo de procuração para o João”. Se não houver modelo e o usuário quiser enviar um novo, abrir_upload=true. Aceita valores em texto livre e cliente_id para preencher automático.',
    input_schema: {
      type: 'object',
      properties: {
        modelo_id: { type: 'string', description: 'UUID do modelo pessoal, se já conhecido' },
        nome: {
          type: 'string',
          description: 'Busca pelo nome (ex.: procuração, salário-maternidade)',
        },
        abrir_upload: {
          type: 'boolean',
          description: 'true para pedir upload/clonagem de um novo modelo do advogado',
        },
        cliente_id: { type: 'string', description: 'Cliente cadastrado para preencher campos' },
        valores: {
          type: 'object',
          description: 'Valores já conhecidos (texto livre distribuído nos campos)',
          additionalProperties: { type: 'string' },
        },
      },
    },
  },
  {
    name: 'listar_modelos_clonados',
    description:
      'Lista os modelos que o advogado já clonou / salvou em Meus modelos e o que a memória da IA registrou. Use para perguntas como “quais modelos eu já clonei?”, “meus modelos pessoais”, “o que a IA aprendeu dos meus modelos”.',
    input_schema: {
      type: 'object',
      properties: {
        busca: { type: 'string', description: 'Filtro opcional por nome' },
      },
    },
  },
  {
    name: 'avaliar_peticao',
    description:
      'Abre o card de Avaliação da peça (só quando o advogado pedir: avalie, julgue, dá uma nota, isso passa?, o que o juiz diria?, analise a petição, visão do INSS). NÃO avaliar sozinha. Use documento da memória se houver; modo=avaliar|juiz|inss.',
    input_schema: {
      type: 'object',
      properties: {
        documento_id: {
          type: 'string',
          description: 'UUID do documento. Se omitido, usa o mais recente da memória da conversa.',
        },
        modo: {
          type: 'string',
          description: 'avaliar (padrão) | juiz | inss',
        },
        mensagem: {
          type: 'string',
          description: 'Pedido original do advogado (para contexto)',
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
    case 'clonar_modelo_pessoal':
      return clonarModeloPessoalTool(ctx, input)
    case 'usar_modelo_pessoal':
      return usarModeloPessoalHint(ctx, input)
    case 'listar_modelos_clonados':
      return listarModelosClonados(ctx, input)
    case 'avaliar_peticao':
      return avaliarPeticaoHint(ctx, input)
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
      'id, title, agent_type, client_id, client_name, created_at, lawyer_id, content, form_data',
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
      const blob = `${d.agent_type || ''} ${d.title || ''}`.toLowerCase()
      return blob.includes(tipo)
    })
  }
  if (!clienteId && clienteNome) {
    const n = clienteNome.toLowerCase()
    rows = rows.filter((d) => String(d.client_name || '').toLowerCase().includes(n))
  }

  rows = rows.slice(0, limite)

  const documentos: DocumentoToolCard[] = rows.map((d) => {
    const fd =
      d.form_data && typeof d.form_data === 'object'
        ? (d.form_data as Record<string, unknown>)
        : null
    const temPdf = Boolean(
      (fd && typeof fd.file_url === 'string' && fd.file_url) ||
        (fd && typeof fd.storage_path === 'string' && fd.storage_path),
    )
    return {
      id: String(d.id),
      title: String(d.title || d.agent_type || 'Documento'),
      agentType: d.agent_type ? String(d.agent_type) : null,
      tipoLabel: String(d.agent_type || 'Petição'),
      createdAt: String(d.created_at),
      autorNome: lawyers.get(String(d.lawyer_id)) || null,
      clientId: d.client_id ? String(d.client_id) : null,
      clientName: d.client_name ? String(d.client_name) : null,
      temPdf,
      temContent: Boolean(d.content),
    }
  })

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
      'id, title, agent_type, client_id, client_name, created_at, lawyer_id, content, form_data',
    )
    .eq('id', id)
    .in('lawyer_id', ids)
    .maybeSingle()

  if (error) return { error: error.message }
  if (!data) return { error: 'Documento não encontrado ou sem permissão' }

  const content = String(data.content || '')
  const fd =
    data.form_data && typeof data.form_data === 'object'
      ? (data.form_data as Record<string, unknown>)
      : null
  const fileUrl =
    fd && typeof fd.file_url === 'string' ? fd.file_url : null
  return {
    ui: 'documento_aberto',
    documento: {
      id: data.id,
      title: data.title || data.agent_type || 'Documento',
      agentType: data.agent_type,
      clientId: data.client_id,
      clientName: data.client_name,
      createdAt: data.created_at,
      fileUrl,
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
      'Confirme para abrir a prévia ao vivo no painel. Operações por parágrafo; nada é salvo antes de Aceitar. Conta 1 mensagem.',
  }
}

async function listarModelos(ctx: ToolCtx, input: Record<string, unknown>) {
  const tipo = String(input.tipo || '').trim().toLowerCase()
  const busca = String(input.busca || input.nome || '').trim().toLowerCase()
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
      pessoal: true as const,
    }))
  const proprios = (data || []).map((m) => ({
    id: m.id,
    nome: m.nome,
    tipo: m.tipo,
    origem: 'escritorio' as const,
    pessoal: false as const,
  }))
  const padrao = MODELOS_PADRAO.map((m) => ({
    id: `padrao:${m.id}`,
    nome: m.nome,
    tipo: m.tipo,
    origem: 'sistema' as const,
    pessoal: false as const,
  }))
  let modelos = [...meus, ...proprios, ...padrao]
  if (tipo === 'pessoal' || tipo === 'meus') {
    modelos = meus
  } else if (tipo) {
    modelos = modelos.filter(
      (m) =>
        String(m.tipo).toLowerCase().includes(tipo) ||
        String(m.origem).includes(tipo) ||
        String(m.nome).toLowerCase().includes(tipo),
    )
  }
  if (busca) {
    modelos = modelos.filter((m) => {
      const blob = `${m.nome} ${m.tipo} ${m.origem}`.toLowerCase()
      return blob.includes(busca) || busca.split(/\s+/).every((p) => blob.includes(p))
    })
  }
  return {
    total: modelos.length,
    modelos: modelos.slice(0, 40),
    ui: 'listar_modelos',
    prompt: modelos.length
      ? busca
        ? `Modelos encontrados para “${busca}” (Meus modelos + escritório):`
        : 'Modelos disponíveis (inclui Meus modelos):'
      : busca
        ? `Nenhum modelo encontrado para “${busca}”.`
        : 'Nenhum modelo encontrado.',
  }
}

function valoresDoInput(input: Record<string, unknown>): Record<string, string> {
  if (!input.valores || typeof input.valores !== 'object') return {}
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(input.valores as Record<string, unknown>)) {
    if (v == null) continue
    out[k] = String(v)
  }
  return out
}

async function clonarModeloPessoalTool(ctx: ToolCtx, input: Record<string, unknown>) {
  const anexo = escolherAnexoParaClonar(
    ctx.memoria?.anexos,
    String(input.anexo_path || '').trim() || null,
    String(input.nome_arquivo || '').trim() || null,
  )
  if (!anexo) {
    return {
      ui: 'usar_modelo_pessoal',
      modelo_id: null,
      modelo: null,
      abrir_upload: true,
      prompt:
        'Não encontrei anexo DOCX/PDF nesta conversa. Envie seu modelo em Word (.docx) — cópia fiel — ou PDF (com aviso).',
    }
  }

  const isPdf =
    anexo.kind === 'pdf' ||
    (anexo.name || '').toLowerCase().endsWith('.pdf') ||
    String(anexo.mime || '').includes('pdf')

  const clonado = await clonarAnexoComoModeloPessoal({
    supabase: ctx.supabase,
    userId: ctx.userId,
    officeId: ctx.acesso.officeId,
    anexo,
    nomeModelo: String(input.nome_modelo || '').trim() || null,
  })

  if (!clonado.ok) {
    return {
      error: clonado.error,
      aviso_pdf: Boolean(clonado.avisoPdf) || isPdf,
      aviso: clonado.aviso || (isPdf ? AVISO_PDF_FIDELIDADE : null),
      ui: isPdf ? 'usar_modelo_pessoal' : null,
      abrir_upload: true,
      prompt: isPdf
        ? `${AVISO_PDF_FIDELIDADE} Posso converter o conteúdo num modelo novo aproximado se você confirmar o upload.`
        : clonado.error,
    }
  }

  const ids = await memberIds(ctx)
  const clienteId =
    String(input.cliente_id || ctx.memoria?.clienteId || '').trim() || null
  let clienteNome: string | null = ctx.memoria?.clienteNome || null
  let cliente: Record<string, unknown> | null = null
  if (clienteId) {
    cliente = await carregarClienteEscritorio(ctx.supabase, clienteId, ids)
    if (cliente) clienteNome = String(cliente.name || clienteNome || '')
  }

  const extras = valoresDoInput(input)
  const valores = valoresDeClienteParaVariaveis(
    cliente,
    clonado.modelo.variaveis,
    extras,
  )

  const payload = montarPayloadPreencher({
    modelo: clonado.modelo,
    valores,
    clienteId,
    clienteNome,
  })

  if (isPdf || clonado.avisoPdf) {
    payload.aviso_pdf = true
    payload.aviso = AVISO_PDF_FIDELIDADE
    payload.prompt = `${AVISO_PDF_FIDELIDADE} Modelo salvo mesmo assim. ${payload.prompt}`
  }

  await aprenderComModeloPessoal(ctx.supabase, {
    lawyerId: ctx.userId,
    officeId: ctx.acesso.officeId,
    modeloId: clonado.modelo.id,
    nomeModelo: clonado.modelo.nome || 'Modelo pessoal',
    tipoPeca: clonado.modelo.tipo || clonado.modelo.categoria || 'peticao',
    previewTexto: clonado.modelo.preview_clone || clonado.modelo.conteudo || null,
    usosCount: clonado.modelo.usos_count,
  })

  return {
    ...payload,
    salvo: true,
    mensagem: `Modelo “${clonado.modelo.nome}” salvo em Meus modelos (privado).`,
  }
}

async function listarModelosClonados(ctx: ToolCtx, input: Record<string, unknown>) {
  const busca = String(input.busca || '').trim().toLowerCase()
  const { data: pessoais } = await listarModelosPessoais(ctx.supabase, {
    lawyerId: ctx.userId,
    officeId: ctx.acesso.officeId,
    incluirEscritorio: true,
  })
  let lista = (pessoais || []).filter((m) => m.status === 'aprovado')
  if (busca) {
    lista = lista.filter((m) => {
      const blob = `${m.nome} ${m.titulo || ''} ${m.tipo || ''} ${m.categoria || ''}`.toLowerCase()
      return blob.includes(busca) || busca.split(/\s+/).every((p) => blob.includes(p))
    })
  }
  const memoria = await listarModelosNaMemoria(ctx.supabase, ctx.userId)
  const modelos = lista.map((m) => ({
    id: m.id,
    nome: m.nome || m.titulo,
    tipo: m.tipo || m.categoria,
    usos: m.usos_count || 0,
    compartilhado: Boolean(m.compartilhado || m.visibilidade === 'escritorio'),
    created_at: m.created_at,
  }))
  return {
    total: modelos.length,
    modelos,
    memoria_registrada: memoria.length,
    ui: 'listar_modelos',
    prompt: modelos.length
      ? `Você já clonou ${modelos.length} modelo(s) em Meus modelos:`
      : 'Você ainda não clonou modelos pessoais. Anexe um DOCX/PDF e peça para clonar.',
  }
}

async function usarModeloPessoalHint(ctx: ToolCtx, input: Record<string, unknown>) {
  const modeloIdHint =
    String(input.modelo_id || ctx.memoria?.modeloPessoalId || '').trim() || null
  const nomeBusca = String(input.nome || input.busca || '').trim()
  const abrirUploadExplicit = input.abrir_upload === true
  const extras = valoresDoInput(input)

  // Se há anexo e o usuário pediu clonar sem id, encaminha para clonagem
  if (
    !modeloIdHint &&
    !nomeBusca &&
    !abrirUploadExplicit &&
    (ctx.memoria?.anexos?.length || 0) > 0
  ) {
    return clonarModeloPessoalTool(ctx, input)
  }

  if (abrirUploadExplicit && !modeloIdHint && !nomeBusca) {
    return {
      ui: 'usar_modelo_pessoal',
      modelo_id: null,
      modelo: null,
      abrir_upload: true,
      prompt:
        'Envie seu modelo em Word (.docx) — cópia fiel — ou PDF (com aviso de fidelidade) para clonar exatamente.',
    }
  }

  let modelo = null as Awaited<ReturnType<typeof obterModeloPessoal>>['data']

  if (modeloIdHint) {
    const got = await obterModeloPessoal(ctx.supabase, modeloIdHint)
    modelo = got.data
  }

  if (!modelo && nomeBusca) {
    const hits = await buscarModeloPessoalPorNome(ctx.supabase, {
      lawyerId: ctx.userId,
      officeId: ctx.acesso.officeId,
      nome: nomeBusca,
    })
    if (hits.length === 1) {
      modelo = hits[0]
    } else if (hits.length > 1) {
      return {
        total: hits.length,
        modelos: hits.slice(0, 20).map((m) => ({
          id: m.id,
          nome: m.nome,
          tipo: m.tipo || 'peticao',
          origem: `pessoal · Modelo de ${m.autor_nome || 'advogado'}`,
          pessoal: true,
        })),
        ui: 'listar_modelos',
        prompt: `Encontrei ${hits.length} modelos pessoais para “${nomeBusca}”. Qual deseja usar?`,
      }
    } else {
      return {
        ui: 'usar_modelo_pessoal',
        modelo_id: null,
        modelo: null,
        abrir_upload: true,
        prompt: `Não achei “${nomeBusca}” em Meus modelos. Envie o DOCX para clonar ou escolha outro nome.`,
      }
    }
  }

  if (!modelo) {
    return {
      ui: 'usar_modelo_pessoal',
      modelo_id: null,
      modelo: null,
      abrir_upload: true,
      prompt:
        'Envie seu modelo em Word (.docx) — ou PDF com aviso — para clonar, ou diga o nome de um modelo já salvo.',
    }
  }

  const ids = await memberIds(ctx)
  const clienteId =
    String(input.cliente_id || ctx.memoria?.clienteId || '').trim() || null
  let clienteNome: string | null = ctx.memoria?.clienteNome || null
  let cliente: Record<string, unknown> | null = null
  if (clienteId) {
    cliente = await carregarClienteEscritorio(ctx.supabase, clienteId, ids)
    if (cliente) clienteNome = String(cliente.name || clienteNome || '')
  }

  const valores = valoresDeClienteParaVariaveis(cliente, modelo.variaveis, extras)
  return montarPayloadPreencher({
    modelo,
    valores,
    clienteId,
    clienteNome,
  })
}

async function avaliarPeticaoHint(ctx: ToolCtx, input: Record<string, unknown>) {
  const mensagem = String(input.mensagem || '').trim()
  const modoInput = String(input.modo || '').trim().toLowerCase()
  let modo: ModoAvaliacao =
    modoInput === 'juiz' || modoInput === 'inss' || modoInput === 'avaliar'
      ? (modoInput as ModoAvaliacao)
      : detectaPedidoAvaliacao(mensagem) || 'avaliar'

  let documentoId =
    String(input.documento_id || '').trim() ||
    (ctx.memoria?.documentoIds && ctx.memoria.documentoIds[0]) ||
    ''

  if (!documentoId) {
    const temAnexos = (ctx.memoria?.anexos?.length || 0) > 0
    return {
      ui: 'avaliacao_peca',
      documento_id: null,
      modo,
      prompt: temAnexos
        ? 'Vou avaliar o texto do anexo. Confirme no card (nada se aplica sozinho).'
        : 'Para avaliar, abra ou escolha uma petição (ou cole o texto / anexe a peça e diga “Avaliar”).',
      status: temAnexos ? 'loading' : 'error',
      erro: temAnexos ? null : 'Nenhum documento na memória desta conversa.',
    }
  }

  // Confirma que o doc existe no escritório
  const ids = await memberIds(ctx)
  const { data, error } = await ctx.supabase
    .from('documents')
    .select('id, title, agent_type, content, lawyer_id')
    .eq('id', documentoId)
    .maybeSingle()

  if (error || !data || !ids.includes(data.lawyer_id)) {
    return {
      ui: 'avaliacao_peca',
      documento_id: null,
      modo,
      prompt: 'Não encontrei esse documento no escritório.',
      status: 'error',
      erro: error?.message || 'Documento inválido',
    }
  }

  const temContent = Boolean(String(data.content || '').trim())
  const labelModo =
    modo === 'juiz' ? 'Visão do juiz' : modo === 'inss' ? 'Visão do INSS' : 'Avaliação da peça'

  return {
    ui: 'avaliacao_peca',
    documento_id: data.id,
    modo,
    agent_type: data.agent_type,
    titulo: data.title,
    tem_content: temContent,
    status: 'loading',
    prompt: `${labelModo}: “${data.title || 'Documento'}”. A UI carrega a nota e as sugestões (nada se aplica sozinho).`,
  }
}
