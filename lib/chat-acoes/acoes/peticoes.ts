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
import type { PontoAnalisePeticao } from '@/lib/chat-acoes/peticoes/analisar'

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
})

const schemaPonto = z.object({
  indice: z.number(),
  titulo: z.string(),
  descricao: z.string().optional().default(''),
  atual: z.string(),
  proposto: z.string(),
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
  precisaConfirmacao: true,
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
      conversationId: ctx.conversationId,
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
      href: r.documentId ? `/documentos?id=${r.documentId}` : '/ia',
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
    'Analisa (leitura) uma petição apontando erros de português, citações, desencontro fatos×pedidos e possível lei desatualizada em lista numerada. Na mesma resposta pergunta se pode corrigir (Corrigir todos / Escolher / Manter como está). Não aplica correções sozinha — use corrigir_peticao depois.',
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
    return {
      ok: true,
      mensagem: resultado.textoResposta,
      href: resultado.documento.id
        ? `/documentos?id=${resultado.documento.id}`
        : null,
      hrefLabel: resultado.documento.id ? 'Abrir petição' : null,
      dados: {
        documentId: resultado.documento.id || null,
        pontos: resultado.pontos,
        opcoesCorrecao: ['Corrigir todos', 'Escolher', 'Manter como está'],
        podeCorrigir: resultado.pontos.length > 0,
      },
    }
  },
}

export const corrigirPeticao: ChatAcaoDefinicao<typeof schemaCorrigirPeticao> = {
  nome: 'corrigir_peticao',
  descricao:
    'Aplica correções aprovadas após analisar_peticao (consome 1 mensagem). modo=todos|escolher|manter; se escolher, passe indices (1-based). Passe os pontos devolvidos em analisar_peticao.dados.pontos. Usa /api/peticao-ajustar-trecho e salva nova edição do documento.',
  schema: schemaCorrigirPeticao,
  permissao: 'generate_petitions',
  precisaConfirmacao: true,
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
      href: `/documentos?id=${r.documentId}`,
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
      href: `/documentos?id=${r.documentId}`,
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

export const ACOES_PETICOES: ChatAcaoDefinicao[] = [
  gerarPeticao,
  analisarPeticao,
  corrigirPeticao,
  avaliarPeticao,
]
