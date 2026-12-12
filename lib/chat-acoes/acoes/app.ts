import 'server-only'

/**
 * Ações gerais do app (tarefas, prazos, documentos, consultas, tutorial, plano).
 * Próximos agentes adicionam aqui; index.ts não deve ser editado.
 */

import { z } from 'zod'
import type { ChatAcaoDefinicao } from '@/lib/chat-acoes/tipos'
import { obterResumoCota } from '@/lib/planos/cota'
import { TIPO_COTA_LABEL } from '@/lib/planos/limites'
import { CHAT_GUIAS, isGuiaChatId } from '@/lib/tutorial'
import {
  montarRespostaGuia,
  resolverGuiaId,
} from '@/lib/chat-acoes/app/guias'
import {
  concluirTarefaChat,
  criarTarefaChat,
  listarTarefasChat,
  reabrirTarefaChat,
} from '@/lib/chat-acoes/app/tarefas'
import {
  abrirDocumentoChat,
  buscarDocumentosChat,
} from '@/lib/chat-acoes/app/documentos'
import {
  resolverDataPrazoInput,
  type ContagemPrazo,
} from '@/lib/chat-acoes/app/prazos-calc'
import { isTaskStatus, STATUS_ROTULO } from '@/lib/tasks'
import { TASK_CATEGORIA_ROTULO } from '@/lib/tarefas/checklists'

const schemaConsultarMeuPlano = z.object({})

export const consultarMeuPlano: ChatAcaoDefinicao<typeof schemaConsultarMeuPlano> = {
  nome: 'consultar_meu_plano',
  descricao:
    'Consulta somente leitura do plano atual e cotas usadas/limites (petições, mensagens, anexos, contratos IA). Use quando o usuário perguntar sobre plano, cota, limite ou quanto já usou neste mês.',
  schema: schemaConsultarMeuPlano,
  permissao: null,
  precisaConfirmacao: false,
  consomeCota: false,
  reversivel: false,
  resumoConfirmacao: () => 'Consultar seu plano e cotas do mês?',
  async handler(ctx) {
    const resumo = await obterResumoCota(ctx.userId, ctx.officeId)
    if (!resumo) {
      return {
        ok: false,
        codigo: 'erro',
        mensagem: 'Não foi possível carregar o consumo do plano agora.',
      }
    }

    const c = resumo.consumo
    const fmt = (usado: number, limite: number) =>
      `${usado}/${resumo.ilimitado || !Number.isFinite(limite) ? '∞' : limite}`

    const linhas = [
      `Plano: ${resumo.planNome}${resumo.ilimitado ? ' (ilimitado)' : ''}`,
      `${TIPO_COTA_LABEL.peticao}: ${fmt(c.peticoes.usado, c.peticoes.limite)}`,
      `${TIPO_COTA_LABEL.mensagem}: ${fmt(c.mensagens.usado, c.mensagens.limite)}`,
      `${TIPO_COTA_LABEL.anexo}: ${fmt(c.anexos.usado, c.anexos.limite)}`,
      `${TIPO_COTA_LABEL.contrato_ia}: ${fmt(c.contratos_ia.usado, c.contratos_ia.limite)}`,
    ]

    return {
      ok: true,
      mensagem: linhas.join(' · '),
      href: '/assinatura',
      hrefLabel: 'Ver meu plano',
      dados: {
        plan: resumo.plan,
        planNome: resumo.planNome,
        ilimitado: resumo.ilimitado,
        peticoes: { usado: c.peticoes.usado, limite: c.peticoes.limite },
        mensagens: { usado: c.mensagens.usado, limite: c.mensagens.limite },
        anexos: { usado: c.anexos.usado, limite: c.anexos.limite },
        contratos_ia: {
          usado: c.contratos_ia.usado,
          limite: c.contratos_ia.limite,
        },
      },
    }
  },
}

const schemaMostrarComo = z.object({
  topico: z
    .string()
    .describe(
      'O que o usuário quer aprender: convidar_equipe, gerar_peticao, cadastrar_cliente, criar_tarefa, ver_consumo, colocar_logo, armazenamento (ou frase livre).',
    ),
})

export const mostrarComo: ChatAcaoDefinicao<typeof schemaMostrarComo> = {
  nome: 'mostrar_como',
  descricao:
    'Explica em passos curtos como fazer algo no app (convidar equipe, gerar petição, cadastrar cliente, criar tarefa, ver consumo/plano, colocar logo, armazenamento) e oferece “Mostrar na tela” com seta destacando o caminho. Use quando o usuário perguntar “como faço X?”.',
  schema: schemaMostrarComo,
  permissao: null,
  precisaConfirmacao: false,
  consomeCota: false,
  reversivel: false,
  async handler(_ctx, input) {
    const id = resolverGuiaId(input.topico)
    if (!id || !isGuiaChatId(id)) {
      const lista = Object.values(CHAT_GUIAS)
        .map((g) => g.titulo)
        .join(', ')
      return {
        ok: false,
        codigo: 'validacao',
        mensagem: `Não reconheci o tópico “${input.topico}”. Posso mostrar: ${lista}.`,
      }
    }
    const guia = CHAT_GUIAS[id]
    const { mensagem, dados } = montarRespostaGuia(guia)
    return { ok: true, mensagem, dados }
  },
}

const schemaCriarTarefa = z.object({
  categoria: z.enum(['judicial', 'administrativo']),
  titulo: z.string().optional(),
  descricao: z.string().optional(),
  beneficio: z.string().optional(),
  cliente_id: z.string().uuid().optional(),
  cliente_nome: z.string().optional(),
  responsavel_id: z.string().uuid().optional(),
  responsavel_nome: z.string().optional(),
  prioridade: z.enum(['baixa', 'normal', 'alta', 'urgente']).optional(),
  prazo: z.string().optional(),
})

export const criarTarefa: ChatAcaoDefinicao<typeof schemaCriarTarefa> = {
  nome: 'criar_tarefa',
  descricao:
    'Cria tarefa Judicial ou Administrativo com checklist pronto e responsável entre os membros. Peça confirmação antes. Use benefício e nome do cliente quando souber; responsável por id ou nome.',
  schema: schemaCriarTarefa,
  /** Qualquer membro autenticado pode criar; atribuição a colegas é validada no helper. */
  permissao: null,
  precisaConfirmacao: true,
  consomeCota: false,
  reversivel: true,
  resumoConfirmacao: (input) => {
    const cat = TASK_CATEGORIA_ROTULO[input.categoria]
    const benef = input.beneficio ? ` · ${input.beneficio}` : ''
    const resp =
      input.responsavel_nome || input.responsavel_id
        ? ` · responsável: ${input.responsavel_nome || input.responsavel_id}`
        : ' · responsável: você'
    const cli = input.cliente_nome ? ` · cliente: ${input.cliente_nome}` : ''
    return `Criar tarefa ${cat}${benef}${cli}${resp} com checklist pronto?`
  },
  async handler(ctx, input) {
    const r = await criarTarefaChat(ctx.supabase, ctx.userId, ctx.officeId, {
      categoria: input.categoria,
      titulo: input.titulo,
      descricao: input.descricao,
      beneficio: input.beneficio,
      cliente_id: input.cliente_id,
      cliente_nome: input.cliente_nome,
      responsavel_id: input.responsavel_id,
      responsavel_nome: input.responsavel_nome,
      prioridade: input.prioridade,
      prazo: input.prazo,
    })
    if (!r.ok) {
      const extras =
        r.candidatos && r.candidatos.length
          ? ` Opções: ${r.candidatos.map((c) => c.nome).join(', ')}.`
          : ''
      return {
        ok: false,
        codigo: r.codigo,
        mensagem: `${r.mensagem}${extras}`,
      }
    }
    return {
      ok: true,
      mensagem: `Tarefa criada ✓ “${r.tarefa.titulo}” (${TASK_CATEGORIA_ROTULO[input.categoria]}) · responsável: ${r.responsavelNome}`,
      href: '/tarefas',
      hrefLabel: 'Ver tarefas',
      dados: {
        tarefaId: r.tarefa.id,
        titulo: r.tarefa.titulo,
        categoria: r.tarefa.categoria,
        checklistItens: r.tarefa.checklist.length,
      },
      undoPayload: { tarefa_id: r.tarefa.id },
    }
  },
  async desfazer(ctx, payload) {
    const id = String(payload.tarefa_id || '')
    if (!id) {
      return { ok: false, codigo: 'validacao', mensagem: 'Sem id da tarefa para desfazer.' }
    }
    const { error } = await ctx.supabase.from('tasks').delete().eq('id', id)
    if (error) {
      return { ok: false, codigo: 'erro', mensagem: error.message }
    }
    return { ok: true, mensagem: 'Criação da tarefa desfeita.' }
  },
}

const schemaListarTarefas = z.object({
  visao: z.enum(['minhas', 'equipe']).optional(),
  status: z.enum(['a_fazer', 'em_andamento', 'concluida']).optional(),
  categoria: z.enum(['judicial', 'administrativo']).optional(),
  responsavel_id: z.string().uuid().optional(),
  limite: z.number().optional(),
})

export const listarTarefas: ChatAcaoDefinicao<typeof schemaListarTarefas> = {
  nome: 'listar_tarefas',
  descricao:
    'Lista tarefas (minhas ou da equipe), com filtros opcionais de status, categoria e responsável.',
  schema: schemaListarTarefas,
  permissao: null,
  precisaConfirmacao: false,
  consomeCota: false,
  reversivel: false,
  async handler(ctx, input) {
    const tarefas = await listarTarefasChat(ctx.supabase, ctx.userId, ctx.officeId, {
      visao: input.visao,
      status: input.status,
      categoria: input.categoria,
      responsavel_id: input.responsavel_id,
      limite: input.limite,
    })
    if (!tarefas.length) {
      return {
        ok: true,
        mensagem: 'Nenhuma tarefa encontrada com esses filtros.',
        dados: { tarefas: [] },
      }
    }
    const linhas = tarefas.slice(0, 12).map((t, i) => {
      const st = STATUS_ROTULO[t.status] || t.status
      const prazo = t.prazo ? ` · prazo ${t.prazo}` : ''
      return `${i + 1}. ${t.titulo} (${st}${prazo})`
    })
    return {
      ok: true,
      mensagem: `Encontrei ${tarefas.length} tarefa(s):\n${linhas.join('\n')}`,
      href: '/tarefas',
      hrefLabel: 'Abrir tarefas',
      dados: {
        total: tarefas.length,
        tarefas: tarefas.map((t) => ({
          id: t.id,
          titulo: t.titulo,
          status: t.status,
          categoria: t.categoria,
          prazo: t.prazo,
          responsavel_id: t.responsavel_id,
        })),
      },
    }
  },
}

const schemaConcluirTarefa = z.object({
  tarefa_id: z.string().uuid(),
  titulo: z.string().optional(),
})

export const concluirTarefa: ChatAcaoDefinicao<typeof schemaConcluirTarefa> = {
  nome: 'concluir_tarefa',
  descricao:
    'Marca uma tarefa como concluída (confirmação; reversível por alguns minutos). Informe tarefa_id.',
  schema: schemaConcluirTarefa,
  permissao: null,
  precisaConfirmacao: true,
  consomeCota: false,
  reversivel: true,
  resumoConfirmacao: (input) =>
    `Concluir a tarefa${input.titulo ? ` “${input.titulo}”` : ''}?`,
  async handler(ctx, input) {
    const r = await concluirTarefaChat(ctx.supabase, ctx.userId, input.tarefa_id)
    if (!r.ok) {
      return { ok: false, codigo: r.codigo, mensagem: r.mensagem }
    }
    return {
      ok: true,
      mensagem: `Tarefa concluída ✓ “${r.tarefa.titulo}”`,
      href: '/tarefas',
      hrefLabel: 'Ver tarefas',
      dados: { tarefaId: r.tarefa.id, status: r.tarefa.status },
      undoPayload: {
        tarefa_id: r.tarefa.id,
        status_anterior: r.statusAnterior,
      },
    }
  },
  async desfazer(ctx, payload) {
    const id = String(payload.tarefa_id || '')
    const statusRaw = payload.status_anterior
    const statusAnterior = isTaskStatus(statusRaw) ? statusRaw : 'a_fazer'
    if (!id) {
      return { ok: false, codigo: 'validacao', mensagem: 'Sem id da tarefa.' }
    }
    const r = await reabrirTarefaChat(ctx.supabase, ctx.userId, id, statusAnterior)
    if (!r.ok) return { ok: false, codigo: 'erro', mensagem: r.mensagem }
    return { ok: true, mensagem: 'Conclusão da tarefa desfeita.' }
  },
}

const schemaCriarPrazo = z.object({
  titulo: z.string().min(1),
  tipo: z.string().optional(),
  data_prazo: z.string().optional(),
  data_base: z
    .string()
    .optional()
    .describe('Data da intimação/decisão (AAAA-MM-DD) para calcular o vencimento'),
  dias: z.number().optional().describe('Quantidade de dias a partir da data_base'),
  contagem: z
    .enum(['uteis', 'corridos'])
    .optional()
    .describe('uteis = dias úteis (pula sáb/dom); corridos = calendário'),
  processo: z.string().optional(),
  cliente: z.string().optional(),
  prioridade: z.enum(['baixa', 'normal', 'alta', 'urgente']).optional(),
  assigned_lawyer_id: z.string().uuid().optional(),
  observacao: z.string().optional(),
  origem: z.string().optional(),
})

function resumoCriarPrazo(input: z.infer<typeof schemaCriarPrazo>): string {
  const resolved = resolverDataPrazoInput({
    data_prazo: input.data_prazo,
    data_base: input.data_base,
    dias: input.dias,
    contagem: (input.contagem as ContagemPrazo | undefined) || 'uteis',
  })
  if ('erro' in resolved) {
    return `Criar prazo “${input.titulo}”? (informe a data)`
  }
  const calc = resolved.calculo
  const dataTxt = resolved.dataPrazo
  const calcTxt = calc ? ` Cálculo: ${calc.resumo}` : ''
  return `Criar prazo “${input.titulo}” com vencimento em ${dataTxt}?${calcTxt}`
}

export const criarPrazo: ChatAcaoDefinicao<typeof schemaCriarPrazo> = {
  nome: 'criar_prazo',
  descricao:
    'Cria um prazo processual (confirmação). Se houver intimação/decisão anexada, use data_base + dias + contagem (uteis|corridos); o código calcula a data e o resumo mostra o cálculo antes de confirmar. Também aceita data_prazo explícita.',
  schema: schemaCriarPrazo,
  permissao: null,
  precisaConfirmacao: true,
  consomeCota: false,
  reversivel: true,
  resumoConfirmacao: resumoCriarPrazo,
  async handler(ctx, input) {
    const resolved = resolverDataPrazoInput({
      data_prazo: input.data_prazo,
      data_base: input.data_base,
      dias: input.dias,
      contagem: input.contagem || 'uteis',
    })
    if ('erro' in resolved) {
      return { ok: false, codigo: 'validacao', mensagem: resolved.erro }
    }

    const insert = {
      lawyer_id: ctx.userId,
      office_id: ctx.officeId,
      titulo: input.titulo.trim(),
      tipo: input.tipo?.trim() || 'Outro',
      data_prazo: resolved.dataPrazo,
      processo: input.processo?.trim() || '',
      cliente: input.cliente?.trim() || '',
      prioridade: input.prioridade || 'normal',
      concluido: false,
      assigned_lawyer_id: input.assigned_lawyer_id || null,
      observacao: input.observacao?.trim() || null,
      origem: input.origem?.trim() || 'chat',
    }

    const { data, error } = await ctx.supabase
      .from('prazos')
      .insert(insert)
      .select('id, titulo, data_prazo')
      .maybeSingle()

    if (error || !data) {
      return {
        ok: false,
        codigo: 'erro',
        mensagem: error?.message || 'Falha ao criar o prazo.',
      }
    }

    const row = data as { id: string; titulo: string; data_prazo: string }
    return {
      ok: true,
      mensagem: `Prazo criado ✓ “${row.titulo}” · vence em ${row.data_prazo}${
        resolved.calculo ? ` (${resolved.calculo.resumo})` : ''
      }`,
      href: '/prazos',
      hrefLabel: 'Ver prazos',
      dados: {
        prazoId: row.id,
        data_prazo: row.data_prazo,
        calculo: resolved.calculo,
      },
      undoPayload: { prazo_id: row.id },
    }
  },
  async desfazer(ctx, payload) {
    const id = String(payload.prazo_id || '')
    if (!id) {
      return { ok: false, codigo: 'validacao', mensagem: 'Sem id do prazo.' }
    }
    const { error } = await ctx.supabase.from('prazos').delete().eq('id', id)
    if (error) return { ok: false, codigo: 'erro', mensagem: error.message }
    return { ok: true, mensagem: 'Criação do prazo desfeita.' }
  },
}

const schemaBuscarDocumentos = z.object({
  cliente_id: z.string().uuid().optional(),
  cliente_nome: z.string().optional(),
  tipo: z.string().optional(),
  limite: z.number().optional(),
})

export const buscarDocumentos: ChatAcaoDefinicao<typeof schemaBuscarDocumentos> = {
  nome: 'buscar_documentos',
  descricao:
    'Lista petições/documentos do escritório por cliente (nome ou id) e tipo. Ex.: “busque as petições da Ana”.',
  schema: schemaBuscarDocumentos,
  permissao: null,
  precisaConfirmacao: false,
  consomeCota: false,
  reversivel: false,
  async handler(ctx, input) {
    const r = await buscarDocumentosChat(ctx.supabase, ctx.userId, ctx.officeId, {
      cliente_id: input.cliente_id,
      cliente_nome: input.cliente_nome,
      tipo: input.tipo,
      limite: input.limite,
    })
    if (!r.ok) return { ok: false, codigo: 'erro', mensagem: r.mensagem }

    if (r.precisaEscolherCliente?.length) {
      return {
        ok: true,
        mensagem: r.mensagem,
        dados: {
          ui: 'escolher_cliente',
          clientes: r.precisaEscolherCliente,
        },
      }
    }

    const linhas = r.documentos.map(
      (d, i) =>
        `${i + 1}. ${d.title}${d.clientName ? ` · ${d.clientName}` : ''} (${d.createdAt.slice(0, 10)})`,
    )
    return {
      ok: true,
      mensagem:
        r.documentos.length > 0
          ? `${r.mensagem}\n${linhas.join('\n')}`
          : r.mensagem,
      dados: {
        ui: r.documentos.length ? 'listar_documentos' : null,
        documentos: r.documentos,
        clienteId: r.clienteId,
        clienteNome: r.clienteNome,
      },
    }
  },
}

const schemaAbrirDocumento = z.object({
  documento_id: z.string().uuid(),
})

export const abrirDocumento: ChatAcaoDefinicao<typeof schemaAbrirDocumento> = {
  nome: 'abrir_documento',
  descricao:
    'Abre um documento/petição pelo id e devolve metadados + trecho do conteúdo, com link para a tela do documento.',
  schema: schemaAbrirDocumento,
  permissao: null,
  precisaConfirmacao: false,
  consomeCota: false,
  reversivel: false,
  async handler(ctx, input) {
    const r = await abrirDocumentoChat(
      ctx.supabase,
      ctx.userId,
      ctx.officeId,
      input.documento_id,
    )
    if (!r.ok) {
      return { ok: false, codigo: 'nao_encontrado', mensagem: r.mensagem }
    }
    return {
      ok: true,
      mensagem: `Documento aberto: “${r.documento.title}”${
        r.documento.clientName ? ` · ${r.documento.clientName}` : ''
      }`,
      href: r.documento.href,
      hrefLabel: 'Abrir documento',
      dados: {
        ui: 'documento_aberto',
        documento: r.documento,
      },
    }
  },
}

export const ACOES_APP: ChatAcaoDefinicao[] = [
  consultarMeuPlano,
  mostrarComo,
  criarTarefa,
  listarTarefas,
  concluirTarefa,
  criarPrazo,
  buscarDocumentos,
  abrirDocumento,
]
