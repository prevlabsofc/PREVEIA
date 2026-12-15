import 'server-only'

/**
 * Ações de petições pelo chat (F2-05, F2-06).
 * NÃO editar lib/chat-acoes/index.ts — só este arquivo + helpers em lib/chat-acoes/peticoes/.
 */

import { z } from 'zod'
import type { ChatAcaoDefinicao } from '@/lib/chat-acoes/tipos'
import { analisarPeticaoPeloChat } from '@/lib/chat-acoes/peticoes/analisar'
import { avaliarPeticaoPeloChat } from '@/lib/chat-acoes/peticoes/avaliar'
import { corrigirPeticaoPeloChat } from '@/lib/chat-acoes/peticoes/corrigir'
import { gerarPeticaoPeloChat } from '@/lib/chat-acoes/peticoes/gerar'
import { gerarPeticaoSeguroDefesoPeloChat } from '@/lib/chat-acoes/peticoes/gerar-seguro-defeso'
import { gerarPeticaoSalarioMaternidadePeloChat } from '@/lib/chat-acoes/peticoes/gerar-salario-maternidade'
import { clonarPeticaoEmModeloPeloChat } from '@/lib/chat-acoes/peticoes/clonar-modelo'
import { criarModeloPeloChat } from '@/lib/chat-acoes/peticoes/criar-modelo'
import type { PontoAnalisePeticao } from '@/lib/chat-acoes/peticoes/analisar'
import {
  inputSchemaAnthropicSeguroDefeso,
  schemaGerarPeticaoSeguroDefeso,
} from '@/lib/seguro-defeso/schema-chat'
import { dadosUiSeguroDefesoGerado } from '@/lib/seguro-defeso/resultado-chat'
import {
  inputSchemaAnthropicSalarioMaternidade,
  schemaGerarPeticaoSalarioMaternidade,
} from '@/lib/salario-maternidade/schema-chat'

const schemaGerarPeticao = z.object({
  cliente_id: z.string().optional().nullable(),
  cliente_nome: z.string().optional().nullable(),
  agente: z
    .string()
    .optional()
    .nullable()
    .describe('Chave do agente (ex.: salario-maternidade-rural)'),
  beneficio: z
    .string()
    .optional()
    .nullable()
    .describe('Nome do benefício se a chave do agente não for conhecida'),
  fatos: z.string().optional().nullable(),
  der: z.string().optional().nullable(),
  nb: z.string().optional().nullable(),
  documentos: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .nullable(),
  observacoes: z.string().optional().nullable(),
  form_data: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional().nullable(),
  anexos_paths: z.array(z.string()).optional().nullable(),
  ignorar_avisos: z
    .boolean()
    .optional()
    .nullable()
    .describe(
      'true = gerar mesmo assim após avisos jurídicos (não ignora bloqueios objetivos)',
    ),
})

const schemaPonto = z.object({
  indice: z.number(),
  titulo: z.string(),
  descricao: z.string().optional().default(''),
  atual: z.string(),
  proposto: z.string(),
  categoria: z.enum(['forma', 'merito']).optional(),
})

const schemaAnalisarPeticao = z.object({
  documento_id: z.string().optional().nullable(),
  texto: z
    .string()
    .optional()
    .nullable()
    .describe('Texto da petição se ainda não houver document_id'),
})

const schemaCorrigirPeticao = z.object({
  documento_id: z.string(),
  modo: z.enum(['todos', 'escolher', 'manter']),
  indices: z
    .array(z.number())
    .optional()
    .nullable()
    .describe('Números 1-based dos pontos quando modo=escolher'),
  pontos: z
    .array(schemaPonto)
    .optional()
    .nullable()
    .describe('Pontos devolvidos por analisar_peticao (obrigatório exceto modo=manter)'),
})

const schemaAvaliarPeticao = z.object({
  documento_id: z.string(),
  modo: z
    .enum(['avaliar', 'juiz', 'inss'])
    .optional()
    .nullable()
    .describe('avaliar (padrão) | juiz | inss'),
  mensagem: z.string().optional().nullable(),
})

export const gerarPeticao: ChatAcaoDefinicao<typeof schemaGerarPeticao> = {
  nome: 'gerar_peticao',
  descricao:
    'Gera uma petição previdenciária com o mesmo gerador/modelos do app (consome 1 petição). Peça antes: cliente, benefício/agente, fatos, DER/NB e documentos. Se houver anexos/imagens/petições no chat, use os resumos já salvos. Após confirmar, o documento entra no fluxo de revisão/download.',
  schema: schemaGerarPeticao,
  permissao: 'generate_petitions',
  /** Cartão Confirmar pulado pelo pipeline (ACOES_GERACAO_SEM_CONFIRMAR_CARTAO). */
  precisaConfirmacao: false,
  consomeCota: { tipo: 'peticao', quantidade: 1 },
  reversivel: false,
  resumoConfirmacao: (input) => {
    const nome = (input.cliente_nome || '').trim() || 'cliente informado'
    const tipo = (input.agente || input.beneficio || 'petição').trim()
    return `Gerar petição (${tipo}) para ${nome}?`
  },
  async handler(ctx, input) {
    const r = await gerarPeticaoPeloChat(ctx.supabase, {
      input,
      userId: ctx.userId,
      conversationId: ctx.conversationId,
    })
    if (!r.ok) {
      return {
        ok: false,
        codigo:
          r.codigo === 'validacao'
            ? 'validacao'
            : r.codigo === 'unauthorized'
              ? 'unauthorized'
              : 'erro',
        mensagem: r.mensagem,
      }
    }
    return {
      ok: true,
      mensagem: r.mensagem,
      href: r.documentId ? `/documentos/${r.documentId}` : '/ia',
      hrefLabel: r.documentId ? 'Abrir documento' : 'Ir à IA',
      dados: {
        documentId: r.documentId,
        title: r.title,
        agentType: r.agentType,
      },
    }
  },
}

export const analisarPeticao: ChatAcaoDefinicao<typeof schemaAnalisarPeticao> = {
  nome: 'analisar_peticao',
  descricao:
    'Analisa petição anexada (.docx/.pdf) ou colada. APLICA AUTOMATICAMENTE correções de forma (ortografia, concordância, gênero, numeração, coerência nomes/CPF/datas, linguagem formal) e lista sugestões de mérito à parte (use corrigir_peticao com indices para aplicar uma a uma). Sem cartão Confirmar.',
  schema: schemaAnalisarPeticao,
  permissao: 'generate_petitions',
  precisaConfirmacao: false,
  consomeCota: false,
  reversivel: false,
  async handler(ctx, input) {
    const r = await analisarPeticaoPeloChat(ctx.supabase, {
      userId: ctx.userId,
      officeId: ctx.officeId,
      documentId: String(input.documento_id || ''),
      conversationId: ctx.conversationId,
      textoLivre: input.texto,
    })
    if (!r.ok) {
      return {
        ok: false,
        codigo:
          r.codigo === 'nao_encontrado'
            ? 'nao_encontrado'
            : r.codigo === 'validacao'
              ? 'validacao'
              : 'erro',
        mensagem: r.mensagem,
      }
    }

    const { resultado } = r
    let correcoesAplicadas = 0
    if (resultado.pontosForma.length > 0 && resultado.documento.id) {
      const corr = await corrigirPeticaoPeloChat(ctx.supabase, {
        userId: ctx.userId,
        officeId: ctx.officeId,
        documentId: resultado.documento.id,
        modo: 'todos',
        pontos: resultado.pontosForma,
      })
      if (corr.ok) correcoesAplicadas = corr.aplicados
    }

    const cabeca =
      correcoesAplicadas > 0
        ? `${correcoesAplicadas} correção(ões) de forma aplicadas automaticamente.\n\n`
        : ''

    return {
      ok: true,
      mensagem: `${cabeca}${resultado.textoResposta}`.trim(),
      href: resultado.documento.id
        ? `/documentos/${resultado.documento.id}`
        : null,
      hrefLabel: resultado.documento.id ? 'Abrir no editor' : null,
      dados: {
        ui: 'analise_peticao_resultado',
        documentId: resultado.documento.id || null,
        pontos: resultado.pontos,
        pontosForma: resultado.pontosForma,
        pontosMerito: resultado.pontosMerito,
        correcoesAplicadas,
        opcoesCorrecao: resultado.pontosMerito.length
          ? ['Aplicar mérito', 'Manter como está']
          : [],
        podeCorrigir: resultado.pontosMerito.length > 0,
      },
    }
  },
}

export const corrigirPeticao: ChatAcaoDefinicao<typeof schemaCorrigirPeticao> = {
  nome: 'corrigir_peticao',
  descricao:
    'Aplica correções (em especial sugestões de mérito) após analisar_peticao. modo=todos|escolher|manter; se escolher, passe indices (1-based). Passe os pontos de analisar_peticao.dados.pontos ou pontosMerito. Sem cartão Confirmar. Consome 1 mensagem.',
  schema: schemaCorrigirPeticao,
  permissao: 'generate_petitions',
  precisaConfirmacao: false,
  consomeCota: { tipo: 'mensagem', quantidade: 1 },
  reversivel: false,
  resumoConfirmacao: (input) => {
    if (input.modo === 'manter') return 'Manter a petição sem alterações?'
    if (input.modo === 'escolher') {
      const n = (input.indices || []).length
      return `Corrigir ${n || 'os'} ponto(s) escolhido(s) da petição?`
    }
    const n = (input.pontos || []).length
    return `Corrigir todos os ${n || ''} pontos apontados na análise?`.replace(
      /\s+/g,
      ' ',
    )
  },
  async handler(ctx, input) {
    const pontos = (input.pontos || []) as PontoAnalisePeticao[]
    const r = await corrigirPeticaoPeloChat(ctx.supabase, {
      userId: ctx.userId,
      officeId: ctx.officeId,
      documentId: input.documento_id,
      modo: input.modo,
      indices: input.indices,
      pontos,
    })
    if (!r.ok) {
      return {
        ok: false,
        codigo:
          r.codigo === 'nao_encontrado'
            ? 'nao_encontrado'
            : r.codigo === 'validacao'
              ? 'validacao'
              : 'erro',
        mensagem: r.mensagem,
      }
    }
    return {
      ok: true,
      mensagem: r.mensagem,
      href: `/documentos/${r.documentId}`,
      hrefLabel: 'Abrir documento',
      dados: {
        documentId: r.documentId,
        aplicados: r.aplicados,
      },
    }
  },
}

export const avaliarPeticao: ChatAcaoDefinicao<typeof schemaAvaliarPeticao> = {
  nome: 'avaliar_peticao',
  descricao:
    'Avalia ou julga uma petição sob demanda (avalie / julgue / visão do juiz / visão do INSS). Devolve nota por critério (fundamentação, fatos/provas, pedidos/coerência, português/clareza, citações/forma) e comentário curto. Não avaliar sem o advogado pedir.',
  schema: schemaAvaliarPeticao,
  permissao: 'generate_petitions',
  precisaConfirmacao: false,
  consomeCota: false,
  reversivel: false,
  async handler(ctx, input) {
    const r = await avaliarPeticaoPeloChat(ctx.supabase, {
      userId: ctx.userId,
      officeId: ctx.officeId,
      documentId: input.documento_id,
      modo: input.modo,
      mensagem: input.mensagem,
      conversationId: ctx.conversationId,
    })
    if (!r.ok) {
      return {
        ok: false,
        codigo:
          r.codigo === 'nao_encontrado'
            ? 'nao_encontrado'
            : r.codigo === 'validacao'
              ? 'validacao'
              : 'erro',
        mensagem: r.mensagem,
      }
    }
    return {
      ok: true,
      mensagem: r.mensagem,
      href: `/documentos/${r.documentId}`,
      hrefLabel: 'Abrir petição',
      dados: {
        documentId: r.documentId,
        notaGeral: r.avaliacao.notaGeral,
        forcaGeral: r.avaliacao.forcaGeral,
        modo: r.avaliacao.modo,
        criterios: r.avaliacao.criterios.map((c) => ({
          id: c.id,
          label: c.label,
          nota: c.nota,
        })),
      },
    }
  },
}

const schemaRegraSecao = z.object({
  id: z.string(),
  titulo: z.string(),
  deve: z.string().default(''),
  nao_deve: z.string().default(''),
})

const schemaClonarPeticaoModelo = z.object({
  anexo_path: z
    .string()
    .optional()
    .nullable()
    .describe('Path do PDF/DOCX anexado no chat'),
  nome_arquivo: z.string().optional().nullable(),
  documento_id: z
    .string()
    .optional()
    .nullable()
    .describe('UUID de documento já gerado no app, se não houver anexo'),
  nome_modelo: z.string().optional().nullable(),
  beneficio: z.string().optional().nullable(),
  decisao_revisao: z
    .enum(['corrigir', 'manter'])
    .optional()
    .nullable()
    .describe('Após avisos: corrigir ou manter como está'),
  modelo_id: z
    .string()
    .optional()
    .nullable()
    .describe('Id do rascunho na 2ª passagem (após Quer corrigir ou manter?)'),
})

const schemaCriarModelo = z.object({
  nome: z.string().optional().nullable(),
  beneficio: z
    .string()
    .optional()
    .nullable()
    .describe('Benefício / tipo de petição (obrigatório)'),
  vara_juizo: z.string().optional().nullable(),
  teses: z.string().optional().nullable(),
  pedidos: z.string().optional().nullable(),
  estilo: z
    .string()
    .optional()
    .nullable()
    .describe('Tom/estrutura preferidos do escritório'),
  jurisprudencia_preferida: z.string().optional().nullable(),
  clausulas_recorrentes: z.string().optional().nullable(),
  regras_secoes: z.array(schemaRegraSecao).optional().nullable(),
  conteudo: z
    .string()
    .optional()
    .nullable()
    .describe('Texto completo do modelo se o advogado já trouxe pronto'),
})

export const clonarPeticaoEmModelo: ChatAcaoDefinicao<typeof schemaClonarPeticaoModelo> = {
  nome: 'clonar_peticao_em_modelo',
  descricao:
    'Clona uma petição (PDF/DOCX anexado ou documento_id) em modelo do escritório: troca dados pessoais por {{nome}}, {{cpf}}, {{nb}}, {{endereco}}, datas e valores; analisa português/citações/fatos×pedidos/lei; pergunta “Quer corrigir ou manter como está?”; na 2ª chamada use modelo_id + decisao_revisao. Salva na aba Modelos do escritório. Consome 1 petição ao finalizar. Aprende estilo sem guardar PII.',
  schema: schemaClonarPeticaoModelo,
  permissao: 'generate_petitions',
  precisaConfirmacao: true,
  consomeCota: { tipo: 'peticao', quantidade: 1 },
  reversivel: false,
  resumoConfirmacao: (input) => {
    if (input.modelo_id && input.decisao_revisao) {
      return input.decisao_revisao === 'corrigir'
        ? 'Corrigir o rascunho e salvar como modelo do escritório (1 petição)?'
        : 'Manter como está e salvar como modelo do escritório (1 petição)?'
    }
    const nome = (input.nome_modelo || input.nome_arquivo || 'petição anexada').trim()
    return `Clonar “${nome}” em modelo do escritório (anonimiza dados; pode consumir 1 petição)?`
  },
  async handler(ctx, input) {
    const r = await clonarPeticaoEmModeloPeloChat(ctx.supabase, {
      userId: ctx.userId,
      officeId: ctx.officeId,
      conversationId: ctx.conversationId,
      input,
    })
    if (!r.ok) {
      return {
        ok: false,
        codigo:
          r.codigo === 'nao_encontrado'
            ? 'nao_encontrado'
            : r.codigo === 'validacao'
              ? 'validacao'
              : 'erro',
        mensagem: r.mensagem,
      }
    }
    return {
      ok: true,
      mensagem: r.mensagem,
      href: '/modelos#modelos-escritorio',
      hrefLabel: 'Abrir Modelos do escritório',
      dados: {
        modeloId: r.modelo.id,
        nome: r.modelo.nome,
        aguardandoDecisao: r.aguardandoDecisao,
        avisos: r.avisos,
        consumiuCota: r.consumiuCota,
        opcoes: r.aguardandoDecisao
          ? ['Corrigir', 'Manter como está']
          : undefined,
      },
    }
  },
}

export const criarModelo: ChatAcaoDefinicao<typeof schemaCriarModelo> = {
  nome: 'criar_modelo',
  descricao:
    'Cria um modelo de petição do escritório pelo chat. Peça antes: benefício, vara/juízo, teses, pedidos; extras opcionais: estilo, jurisprudência preferida da base, cláusulas recorrentes. Monta o modelo com {{nome}}, {{cpf}}, {{nb}}, {{endereco}}… e regras do que a IA deve/não deve escrever em cada seção. Salva em Modelos do escritório. Exige confirmação.',
  schema: schemaCriarModelo,
  permissao: 'generate_petitions',
  precisaConfirmacao: true,
  consomeCota: false,
  reversivel: false,
  resumoConfirmacao: (input) => {
    const ben = (input.beneficio || 'petição').trim()
    const nome = (input.nome || '').trim()
    return nome
      ? `Criar modelo do escritório “${nome}” (${ben})?`
      : `Criar modelo do escritório para ${ben}?`
  },
  async handler(ctx, input) {
    const r = await criarModeloPeloChat(ctx.supabase, {
      userId: ctx.userId,
      officeId: ctx.officeId,
      input,
    })
    if (!r.ok) {
      return {
        ok: false,
        codigo: r.codigo === 'validacao' ? 'validacao' : 'erro',
        mensagem: r.mensagem,
      }
    }
    return {
      ok: true,
      mensagem: r.mensagem,
      href: '/modelos#modelos-escritorio',
      hrefLabel: 'Abrir Modelos do escritório',
      dados: {
        modeloId: r.modelo.id,
        nome: r.modelo.nome,
        beneficio: r.modelo.beneficio,
        regrasSecoes: r.modelo.regras_secoes || [],
      },
    }
  },
}

export const gerarPeticaoSeguroDefeso: ChatAcaoDefinicao<
  typeof schemaGerarPeticaoSeguroDefeso
> = {
  nome: 'gerar_peticao_seguro_defeso',
  descricao:
    'Gera a petição de Seguro-Defeso (pescador/ribeirinho/defeso) e a folha de rosto com o MESMO motor do formulário (matriz V3). Extraia TODOS os campos do texto colado para form_data (schema = formulário). entrevista_integral aceita texto ou lista {pergunta,resposta}. sintese_respostas_favoraveis é obrigatória; sintese_indeferimentos é opcional (folha — sistema preenche se vazia; NÃO confundir com a das respostas favoráveis). Se a ferramenta devolver faltantes: repasse a mensagem SEM reescrever. Se o usuário mandar os dados faltantes OU disser Gerar/gera/manda/faz/ok gera, chame de novo e GERE imediatamente (sim/não ausentes=Não; obrigatórios vazios viram [COMPLETAR] na peça — NÃO peça nova confirmação nem repita a lista). Se a mensagem trouxer todos os dados, gere direto. Sem cartão Confirmar. NÃO invente valor. NÃO escreva texto jurídico. NÃO use criar_peticao nem gerar_peticao genérico.',
  schema: schemaGerarPeticaoSeguroDefeso,
  inputSchemaAnthropic: inputSchemaAnthropicSeguroDefeso(),
  permissao: 'generate_petitions',
  /** Sem cartão Confirmar — a resposta «Gerar» no chat é a confirmação. */
  precisaConfirmacao: false,
  consomeCota: false,
  reversivel: false,
  async handler(ctx, input) {
    const r = await gerarPeticaoSeguroDefesoPeloChat(ctx.supabase, {
      input: {
        ...input,
        mensagem: ctx.ultimaMensagemUsuario || null,
      },
      userId: ctx.userId,
      conversationId: ctx.conversationId,
      pedidoGerar: ctx.pedidoGerar,
    })
    if (!r.ok) {
      return {
        ok: false,
        codigo:
          r.codigo === 'validacao'
            ? 'validacao'
            : r.codigo === 'unauthorized'
              ? 'unauthorized'
              : 'erro',
        mensagem: r.mensagem,
        dados: {
          status: 'erro',
          ui: 'seguro_defeso_gerado',
          formData: r.formData || {},
          resumo: r.resumo || null,
          title: 'Seguro-Defeso',
        },
      }
    }
    if (r.status === 'faltando') {
      return {
        ok: true,
        mensagem: r.mensagem,
        href: null,
        hrefLabel: null,
        dados: {
          status: 'faltando',
          faltantes: r.faltantes,
          assumirNao: r.assumirNao,
          rascunho: r.rascunho,
          perguntarFolha: r.perguntarFolha === true,
          ui: 'seguro_defeso_faltando',
        },
      }
    }
    return {
      ok: true,
      mensagem: r.mensagem,
      // Link só no cartão (botão Abrir documento) — não no texto cru da IA.
      href: null,
      hrefLabel: null,
      // Sem texto/formData no stream — cartão carrega pelo documentoId.
      dados: dadosUiSeguroDefesoGerado({
        documentId: r.documentId,
        title: r.title,
        agentType: r.agentType,
        resumo: r.resumo,
        avisoTeste: r.avisoTeste,
        avisoFiguras: r.avisoFiguras,
        assumidos: r.assumidos,
        linhaAssumidos: r.linhaAssumidos,
        hrefResultado: r.hrefResultado,
      }),
    }
  },
}

export const gerarPeticaoSalarioMaternidade: ChatAcaoDefinicao<
  typeof schemaGerarPeticaoSalarioMaternidade
> = {
  nome: 'gerar_peticao_salario_maternidade',
  descricao:
    'Gera peticao de Salario-Maternidade (rural, CI, facultativa ou CLT) com o mesmo motor do formulario. Extraia campos para form_data. Se faltar dado: repasse a mensagem. Se o usuario disser Gerar/gera/manda/faz, chame de novo e GERE (campos vazios viram [COMPLETAR]). Sem cartao Confirmar. Nao invente. Nao use criar_peticao generico para SM.',
  schema: schemaGerarPeticaoSalarioMaternidade,
  inputSchemaAnthropic: inputSchemaAnthropicSalarioMaternidade(),
  permissao: 'generate_petitions',
  precisaConfirmacao: false,
  consomeCota: { tipo: 'peticao', quantidade: 1 },
  reversivel: false,
  async handler(ctx, input) {
    const r = await gerarPeticaoSalarioMaternidadePeloChat(ctx.supabase, {
      input: {
        ...input,
        mensagem: ctx.ultimaMensagemUsuario || null,
      },
      userId: ctx.userId,
      conversationId: ctx.conversationId,
      pedidoGerar: ctx.pedidoGerar,
    })
    if (!r.ok) {
      return {
        ok: false,
        codigo:
          r.codigo === 'validacao'
            ? 'validacao'
            : r.codigo === 'unauthorized'
              ? 'unauthorized'
              : 'erro',
        mensagem: r.mensagem,
      }
    }
    if (r.status === 'faltando') {
      return {
        ok: true,
        mensagem: r.mensagem,
        href: null,
        hrefLabel: null,
        dados: {
          status: 'faltando_sm',
          faltantes: r.faltantes,
          rascunho: r.rascunho,
          agentType: r.agentType,
          perguntarFolha: r.perguntarFolha === true,
          ui: 'salario_maternidade_faltando',
        },
      }
    }
    return {
      ok: true,
      mensagem: r.mensagem,
      href: null,
      hrefLabel: null,
      dados: {
        status: 'gerado_sm',
        ui: 'salario_maternidade_gerado',
        documentId: r.documentId,
        documentoId: r.documentId,
        title: r.title,
        agentType: r.agentType,
        hrefResultado: r.hrefResultado,
        formData: {},
        texto: null,
      },
    }
  },
}

export const ACOES_PETICOES: ChatAcaoDefinicao[] = [
  gerarPeticao,
  gerarPeticaoSeguroDefeso,
  gerarPeticaoSalarioMaternidade,
  analisarPeticao,
  corrigirPeticao,
  avaliarPeticao,
  clonarPeticaoEmModelo,
  criarModelo,
]
