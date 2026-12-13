import 'server-only'

/**
 * Ações de contratos pelo chat (F2-04).
 * NÃO editar lib/chat-acoes/index.ts — só este arquivo + helpers em contratos/.
 */

import { z } from 'zod'
import type { ChatAcaoDefinicao } from '@/lib/chat-acoes/tipos'
import {
  excluirDocumentoContrato,
  gerarContratoChat,
} from '@/lib/chat-acoes/contratos/gerar'
import { gerarDocumentosClienteChat } from '@/lib/chat-acoes/contratos/gerar-documentos-cliente'

const schemaGerarContrato = z.object({
  cliente_id: z.string().optional().describe('UUID do cliente cadastrado'),
  cliente_nome: z.string().optional(),
  cliente_cpf: z.string().optional(),
  estado_civil: z.string().optional().describe('Obrigatório para o contrato'),
  profissao: z.string().optional(),
  endereco: z.string().optional(),
  cidade: z.string().optional(),
  uf: z.string().optional(),
  cep: z.string().optional(),
  tipo_acao: z
    .string()
    .optional()
    .describe('Benefício/objeto (ex.: Aposentadoria por Idade Rural)'),
  tipo_honorario: z
    .string()
    .optional()
    .describe('êxito/percentual | fixo | misto/mesclado'),
  percentual_retroativo: z.string().optional(),
  percentual_proveito: z.string().optional(),
  meses_proveito: z.string().optional(),
  percentual_danos_astreintes: z.string().optional(),
  valor_fixo: z.string().optional(),
  forma_pagamento: z
    .string()
    .optional()
    .describe('a_vista | parcelas | entrada_parcelas'),
  qtd_parcelas: z.string().optional(),
  valor_entrada: z.string().optional(),
  valor_minimo: z
    .string()
    .optional()
    .describe('Pagamento mínimo se o percentual ficar baixo'),
  majoracao_recurso: z.boolean().optional(),
  majoracao_modo: z.string().optional().describe('porcentagem | valor_fixo'),
  majoracao_valor: z.string().optional(),
  majoracao_fase: z
    .string()
    .optional()
    .describe('recurso_inominado | apelacao_trf | instancias_superiores'),
  prazo_meses: z.string().optional(),
  sem_prazo_estimado: z.boolean().optional(),
  oab_uf: z.string().optional().describe('UF da tabela OAB (oab_tabelas)'),
  oab_item: z.string().optional().describe('Item aplicado da tabela OAB'),
  descricao_servico: z.string().optional(),
  usar_modelo_pessoal: z.boolean().optional(),
  modelo_pessoal_id: z.string().optional().describe('Modelo próprio (Meus modelos)'),
  procuracao_independente: z
    .boolean()
    .optional()
    .describe('true se quiser lembrar de gerar procuração em arquivo separado'),
  personalizar_ia: z
    .boolean()
    .optional()
    .describe('true para consumir cota contrato_ia (personalização)'),
  instrucoes_ia: z.string().optional(),
})

export const gerarContrato: ChatAcaoDefinicao<typeof schemaGerarContrato> = {
  nome: 'gerar_contrato',
  descricao:
    'Gera Contrato de Honorários pelo mesmo fluxo de /contratos: tabela OAB por estado (oab_tabelas), tipo de honorário (êxito/fixo/misto), percentuais (retroativo, proveito econômico + meses, danos morais/astreintes), majoração em recurso, pagamento mínimo, prazo ou sem prazo estimado, modelo próprio e opção de procuração independente. Pergunte só o que faltar. Salva o documento com status de revisão e link para editor/download. Exige confirmação; consome cota de contrato_ia se personalizar_ia/instruções forem usadas (a confirmação já mostra a cota).',
  schema: schemaGerarContrato,
  permissao: 'generate_contracts',
  precisaConfirmacao: true,
  consomeCota: { tipo: 'contrato_ia', quantidade: 1 },
  reversivel: true,
  resumoConfirmacao: (input) => {
    const nome = (input.cliente_nome || input.cliente_id || 'cliente').toString()
    const tipo = input.tipo_honorario || 'honorários'
    const oab = input.oab_uf ? ` OAB/${String(input.oab_uf).toUpperCase()}` : ''
    return `Gerar contrato de ${tipo} para ${nome}${oab}?`
  },
  async handler(ctx, input) {
    const resultado = await gerarContratoChat(ctx.supabase, {
      userId: ctx.userId,
      officeId: ctx.officeId,
      input: {
        cliente_id: input.cliente_id,
        cliente_nome: input.cliente_nome,
        cliente_cpf: input.cliente_cpf,
        estado_civil: input.estado_civil,
        profissao: input.profissao,
        endereco: input.endereco,
        cidade: input.cidade,
        uf: input.uf,
        cep: input.cep,
        tipo_acao: input.tipo_acao,
        tipo_honorario: input.tipo_honorario,
        percentual_retroativo: input.percentual_retroativo,
        percentual_proveito: input.percentual_proveito,
        meses_proveito: input.meses_proveito,
        percentual_danos_astreintes: input.percentual_danos_astreintes,
        valor_fixo: input.valor_fixo,
        forma_pagamento: input.forma_pagamento,
        qtd_parcelas: input.qtd_parcelas,
        valor_entrada: input.valor_entrada,
        valor_minimo: input.valor_minimo,
        majoracao_recurso: input.majoracao_recurso,
        majoracao_modo: input.majoracao_modo,
        majoracao_valor: input.majoracao_valor,
        majoracao_fase: input.majoracao_fase,
        prazo_meses: input.prazo_meses,
        sem_prazo_estimado: input.sem_prazo_estimado,
        oab_uf: input.oab_uf,
        oab_item: input.oab_item,
        descricao_servico: input.descricao_servico,
        usar_modelo_pessoal: input.usar_modelo_pessoal,
        modelo_pessoal_id: input.modelo_pessoal_id,
        procuracao_independente: input.procuracao_independente,
        personalizar_ia: input.personalizar_ia,
        instrucoes_ia: input.instrucoes_ia,
      },
    })

    if (!resultado.ok) {
      const codigo =
        resultado.codigo === 'cota'
          ? 'erro'
          : resultado.codigo === 'validacao' ||
              resultado.codigo === 'nao_encontrado' ||
              resultado.codigo === 'erro'
            ? resultado.codigo
            : 'erro'
      return {
        ok: false,
        codigo,
        mensagem: resultado.mensagem,
      }
    }

    return {
      ok: true,
      mensagem: resultado.mensagem,
      href: resultado.href,
      hrefLabel: 'Abrir no editor / baixar',
      dados: {
        document_id: resultado.documentId,
        titulo: resultado.titulo,
        revisao_status: resultado.revisaoStatus,
        consumiu_cota: resultado.consumiuCota,
        ui: 'contrato_gerado',
      },
      undoPayload: { document_id: resultado.documentId },
    }
  },
  async desfazer(ctx, payload) {
    const id = String(payload.document_id || '')
    if (!id) {
      return { ok: false, codigo: 'erro', mensagem: 'Sem documento para desfazer.' }
    }
    const r = await excluirDocumentoContrato(ctx.supabase, id)
    if (!r.ok) return { ok: false, codigo: 'erro', mensagem: r.mensagem }
    return {
      ok: true,
      mensagem: 'Contrato removido (desfazer).',
    }
  },
}

const schemaGerarDocumentosCliente = z.object({
  cliente_id: z.string().optional().describe('UUID do cliente vinculado'),
  beneficio: z
    .string()
    .optional()
    .describe('Benefício/objeto (ex.: Aposentadoria por Idade Rural)'),
  forcar_procuracao: z
    .string()
    .optional()
    .describe(
      'Se ambíguo: procuracao-adulto | procuracao-a-rogo | procuracao-menor-incapaz',
    ),
  permitir_vazios: z
    .boolean()
    .optional()
    .describe('true = gerar com ______________ nos campos faltantes'),
  confirmar_campos_faltantes: z
    .boolean()
    .optional()
    .describe('true após o advogado aceitar gerar com lacunas'),
})

export const gerarDocumentosCliente: ChatAcaoDefinicao<
  typeof schemaGerarDocumentosCliente
> = {
  nome: 'gerar_documentos_cliente',
  descricao:
    'Gera o kit Contrato de Honorários + procuração certa (adulto / a rogo / menor-incapaz) a partir dos modelos prontos (Custódio ou genérico aprovado). A escolha da procuração é por regra de código (idade, curatela, sabe assinar) — não por IA. Se faltar dado, lista os campos e pergunta se preenche agora ou gera com espaço em branco. Se o cliente não estiver vinculado, pergunte se quer cadastrar/vincular. NÃO consome cota (só preenche campos). Se o advogado pedir alteração de cláusula jurídica, avise que muda o texto do modelo e peça confirmação antes (só naquele documento).',
  schema: schemaGerarDocumentosCliente,
  permissao: 'generate_contracts',
  precisaConfirmacao: true,
  consomeCota: false,
  reversivel: false,
  resumoConfirmacao: (input) => {
    const id = input.cliente_id || 'cliente'
    return `Gerar kit (contrato + procuração) para ${id}? Sem consumo de cota de IA.`
  },
  async handler(ctx, input) {
    const resultado = await gerarDocumentosClienteChat(ctx.supabase, {
      userId: ctx.userId,
      officeId: ctx.officeId,
      input: {
        cliente_id: input.cliente_id,
        beneficio: input.beneficio,
        forcar_procuracao: input.forcar_procuracao,
        permitir_vazios: input.permitir_vazios,
        confirmar_campos_faltantes: input.confirmar_campos_faltantes,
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
      mensagem: resultado.mensagem,
      href: resultado.href,
      hrefLabel: resultado.hrefLabel,
      dados: resultado.dados,
    }
  },
}

export const ACOES_CONTRATOS: ChatAcaoDefinicao[] = [
  gerarContrato,
  gerarDocumentosCliente,
]
