import 'server-only'

/**
 * Pipeline de execução de ações do chat com todas as travas.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { obterAcao } from '@/lib/chat-acoes/registro'
import { usuarioTemPermissaoAcao } from '@/lib/chat-acoes/permissoes'
import { checarRateAcoesChat } from '@/lib/chat-acoes/rate-limit'
import {
  criarAcaoPendente,
  obterAcaoPendente,
  marcarPendenteUsada,
  pendenteValida,
} from '@/lib/chat-acoes/pending'
import { registrarLogAcao, obterLogPorUndoToken, marcarUndoUsado } from '@/lib/chat-acoes/log'
import {
  AVISO_DOCUMENTO_INSTRUCOES,
  detectarInstrucoesEmDocumento,
  ultimaMensagemPedeAcao,
} from '@/lib/chat-acoes/prompt-injection'
import type {
  ChatAcaoCota,
  ChatAcaoExecucao,
  ChatAcaoHandlerCtx,
  ChatAcaoResultado,
} from '@/lib/chat-acoes/tipos'
import { obterConsumoCota } from '@/lib/planos/cota'
import type { TipoCota } from '@/lib/planos/limites'
import { textoConfirmacaoConsumo } from '@/lib/planos/cota'
import {
  ACOES_GERACAO_SEM_CONFIRMAR_CARTAO,
  mensagemPedeGerarAgora,
} from '@/lib/ia/pedido-gerar'
import type { z } from 'zod'
import {
  mensagemClienteValidacaoSd,
  problemasValidacaoSeguroDefeso,
} from '@/lib/seguro-defeso/schema-chat'

export type ExecutarAcaoOpts = {
  supabase: SupabaseClient
  userId: string
  officeId: string | null
  nome: string
  input: Record<string, unknown>
  conversationId?: string | null
  /** Já confirmado via cartão (token consumido). */
  confirmado?: boolean
  /** Última mensagem do usuário (para forçar confirmação se não pediu). */
  ultimaMensagemUsuario?: string | null
  /** Textos de anexos/documentos marcados como DADOS nesta rodada. */
  textosDados?: string[]
}

function normalizarCota(
  consome: ChatAcaoCota,
): { tipo: TipoCota; quantidade: number } | null {
  if (!consome) return null
  if (consome === true) return { tipo: 'mensagem', quantidade: 1 }
  return {
    tipo: consome.tipo,
    quantidade: Math.max(1, consome.quantidade ?? 1),
  }
}

async function montarCotaInfo(
  userId: string,
  officeId: string | null,
  consome: ChatAcaoCota,
): Promise<{
  tipo: TipoCota
  quantidade: number
  usado: number
  limite: number
} | null> {
  const n = normalizarCota(consome)
  if (!n) return null
  const consumo = await obterConsumoCota({ userId, officeId })
  if (!consumo) {
    return { tipo: n.tipo, quantidade: n.quantidade, usado: 0, limite: 0 }
  }
  const mapa = {
    peticao: consumo.peticoes,
    mensagem: consumo.mensagens,
    anexo: consumo.anexos,
    contrato_ia: consumo.contratos_ia,
  } as const
  const barra = mapa[n.tipo]
  return {
    tipo: n.tipo,
    quantidade: n.quantidade,
    usado: barra.usado,
    limite: barra.limite,
  }
}

function precisaConfirmacaoEfetiva(
  precisaBase: boolean,
  consomeCota: ChatAcaoCota,
  pedidaPeloUsuario: boolean,
): boolean {
  if (precisaBase) return true
  if (normalizarCota(consomeCota)) return true
  if (!pedidaPeloUsuario) return true
  return false
}

/**
 * Geração de petição/folha: NUNCA usa cartão «Confirmar ação»
 * (a resposta «Gerar» no chat é a confirmação). Demais ações: regra estrutural.
 */
function forcarConfirmacaoAcao(opts: {
  nome: string
  precisaBase: boolean
  consomeCota: ChatAcaoCota
  pedidaPeloUsuario: boolean
  confirmado: boolean
}): boolean {
  if (opts.confirmado) return false
  if (ACOES_GERACAO_SEM_CONFIRMAR_CARTAO.has(opts.nome)) return false
  return precisaConfirmacaoEfetiva(
    opts.precisaBase,
    opts.consomeCota,
    opts.pedidaPeloUsuario,
  )
}

function resultadoErroValidacaoSchema(
  nome: string,
  error: z.ZodError,
): ChatAcaoResultado {
  const issues = error.issues

  if (nome === 'gerar_peticao_seguro_defeso') {
    const problemas = problemasValidacaoSeguroDefeso(issues)
    const paths = problemas.map((p) => p.path)
    console.warn('[chat-acoes] validacao', { acao: nome, paths })
    const mensagem = mensagemClienteValidacaoSd(problemas)
    return {
      ok: false,
      codigo: 'validacao',
      mensagem,
      dados: {
        status: 'erro',
        ui: 'seguro_defeso_gerado',
        title: 'Seguro-Defeso',
        problemas,
        formData: {},
        resumo: null,
      },
    }
  }

  const paths = issues.map((i) => i.path.map(String).join('.') || '(raiz)')
  console.warn('[chat-acoes] validacao', { acao: nome, paths })
  const partes = issues.map((i) => {
    const path = i.path.map(String).join('.')
    const msg =
      /invalid input/i.test(i.message) || i.message === 'Invalid input'
        ? 'formato inválido'
        : i.message
    return path ? `${path}: ${msg}` : msg
  })
  return {
    ok: false,
    codigo: 'validacao',
    mensagem: `Dados inválidos: ${partes.join('; ')}`,
    dados: { problemas: partes, paths },
  }
}

async function rodarHandler(
  ctx: ChatAcaoHandlerCtx,
  nome: string,
  inputRaw: Record<string, unknown>,
): Promise<{
  parsed: Record<string, unknown>
  resultado: ChatAcaoResultado
  reversivel: boolean
}> {
  const def = obterAcao(nome)
  if (!def) {
    return {
      parsed: inputRaw,
      reversivel: false,
      resultado: {
        ok: false,
        codigo: 'nao_encontrado',
        mensagem: `Ação desconhecida: ${nome}`,
      },
    }
  }

  const parsedResult = def.schema.safeParse(inputRaw)
  if (!parsedResult.success) {
    const resultado = resultadoErroValidacaoSchema(
      nome,
      parsedResult.error,
    )
    return {
      parsed: inputRaw,
      reversivel: false,
      resultado,
    }
  }

  const resultado = await def.handler(ctx, parsedResult.data)
  return {
    parsed: parsedResult.data as Record<string, unknown>,
    resultado,
    reversivel: def.reversivel,
  }
}

/**
 * Executa (ou cria pendência) para uma ação registrada.
 */
export async function executarAcaoChat(
  opts: ExecutarAcaoOpts,
): Promise<ChatAcaoExecucao> {
  const def = obterAcao(opts.nome)
  if (!def) {
    return {
      status: 'bloqueada',
      acao: opts.nome,
      resultado: {
        ok: false,
        codigo: 'nao_encontrado',
        mensagem: `Ação desconhecida: ${opts.nome}`,
      },
      ui: 'resultado_acao',
    }
  }

  // Documento com instruções suspeitas → avisa e não executa.
  const textos = opts.textosDados || []
  if (textos.some((t) => detectarInstrucoesEmDocumento(t))) {
    return {
      status: 'aviso_documento',
      mensagem: AVISO_DOCUMENTO_INSTRUCOES,
      ui: 'aviso_documento',
    }
  }

  const rate = await checarRateAcoesChat(opts.supabase, opts.userId)
  if (!rate.ok) {
    return {
      status: 'bloqueada',
      acao: def.nome,
      resultado: { ok: false, codigo: 'rate_limit', mensagem: rate.mensagem },
      ui: 'resultado_acao',
    }
  }

  const perm = await usuarioTemPermissaoAcao(
    opts.supabase,
    opts.userId,
    opts.officeId,
    def.permissao,
  )
  if (!perm.ok) {
    return {
      status: 'bloqueada',
      acao: def.nome,
      resultado: { ok: false, codigo: 'sem_permissao', mensagem: perm.mensagem },
      ui: 'resultado_acao',
    }
  }

  const pedida = ultimaMensagemPedeAcao(
    opts.ultimaMensagemUsuario,
    def.nome,
    def.descricao,
  )
  const pedidoGerar = mensagemPedeGerarAgora(opts.ultimaMensagemUsuario)
  const forcarConfirmacao = forcarConfirmacaoAcao({
    nome: def.nome,
    precisaBase: def.precisaConfirmacao,
    consomeCota: def.consomeCota,
    pedidaPeloUsuario: pedida,
    confirmado: Boolean(opts.confirmado),
  })

  if (forcarConfirmacao) {
    const parsedPreview = def.schema.safeParse(opts.input)
    const inputOk = parsedPreview.success
      ? (parsedPreview.data as Record<string, unknown>)
      : opts.input

    const cotaInfo = await montarCotaInfo(
      opts.userId,
      opts.officeId,
      def.consomeCota,
    )

    let resumo =
      def.resumoConfirmacao && parsedPreview.success
        ? def.resumoConfirmacao(parsedPreview.data)
        : `Confirmar ação “${def.nome.replace(/_/g, ' ')}”?`

    if (cotaInfo) {
      resumo +=
        ' ' +
        textoConfirmacaoConsumo({
          tipo: cotaInfo.tipo,
          quantidade: cotaInfo.quantidade,
          usado: cotaInfo.usado,
          limite: cotaInfo.limite,
        })
    }

    if (!pedida) {
      resumo =
        'Esta ação não foi pedida claramente na sua última mensagem. ' + resumo
    }

    const criada = await criarAcaoPendente(opts.supabase, {
      userId: opts.userId,
      officeId: opts.officeId,
      acao: def.nome,
      input: inputOk,
      resumo,
      cotaInfo,
      conversationId: opts.conversationId,
    })

    if ('error' in criada) {
      // Migration ainda não aplicada: se não precisa confirmação estrutural e é só leitura, executa.
      if (!def.precisaConfirmacao && !normalizarCota(def.consomeCota) && pedida) {
        // cai para execução abaixo
      } else {
        return {
          status: 'bloqueada',
          acao: def.nome,
          resultado: {
            ok: false,
            codigo: 'erro',
            mensagem:
              criada.error.includes('chat_acoes_pendentes') ||
              criada.error.includes('does not exist')
                ? 'Confirmação de ações indisponível (migration G pendente). Aplique _COPIAR_NO_SUPABASE_20261217_G_chat_acoes.sql.'
                : criada.error,
          },
          ui: 'resultado_acao',
        }
      }
    } else {
      return {
        status: 'pendente',
        acao: def.nome,
        token: criada.token,
        resumo,
        expiresAt: criada.expiresAt,
        cota: cotaInfo,
        ui: 'confirmar_acao',
      }
    }
  }

  const ctx: ChatAcaoHandlerCtx = {
    supabase: opts.supabase,
    userId: opts.userId,
    officeId: opts.officeId,
    conversationId: opts.conversationId,
    confirmado: Boolean(opts.confirmado),
    pedidoGerar,
    ultimaMensagemUsuario: opts.ultimaMensagemUsuario,
  }

  const { parsed, resultado, reversivel } = await rodarHandler(
    ctx,
    def.nome,
    opts.input,
  )

  const log = await registrarLogAcao(opts.supabase, {
    userId: opts.userId,
    officeId: opts.officeId,
    acao: def.nome,
    input: parsed,
    resultado: resultado.ok ? resultado.mensagem : resultado.mensagem,
    sucesso: resultado.ok,
    reversivel: resultado.ok && reversivel,
    undoPayload: resultado.ok ? resultado.undoPayload ?? null : null,
    conversationId: opts.conversationId,
  })

  if (!resultado.ok) {
    return {
      status: 'bloqueada',
      acao: def.nome,
      resultado,
      ui: 'resultado_acao',
    }
  }

  return {
    status: 'executada',
    acao: def.nome,
    resultado,
    logId: log.logId,
    undoToken: log.undoToken,
    undoExpiresAt: log.undoExpiresAt,
    ui: 'resultado_acao',
  }
}

/** Confirma ação pendente pelo token (uso único). */
export async function confirmarAcaoPendenteChat(opts: {
  supabase: SupabaseClient
  userId: string
  officeId: string | null
  token: string
}): Promise<ChatAcaoExecucao> {
  const row = await obterAcaoPendente(opts.supabase, opts.token, opts.userId)
  if (!row) {
    return {
      status: 'bloqueada',
      acao: 'desconhecida',
      resultado: {
        ok: false,
        codigo: 'nao_encontrado',
        mensagem: 'Ação pendente não encontrada.',
      },
      ui: 'resultado_acao',
    }
  }

  const valida = pendenteValida(row)
  if (!valida.ok) {
    return {
      status: 'bloqueada',
      acao: row.acao,
      resultado: { ok: false, codigo: 'erro', mensagem: valida.mensagem },
      ui: 'resultado_acao',
    }
  }

  const marcada = await marcarPendenteUsada(opts.supabase, row.id)
  if (!marcada) {
    return {
      status: 'bloqueada',
      acao: row.acao,
      resultado: {
        ok: false,
        codigo: 'erro',
        mensagem: 'Não foi possível confirmar (já usada ou cancelada).',
      },
      ui: 'resultado_acao',
    }
  }

  return executarAcaoChat({
    supabase: opts.supabase,
    userId: opts.userId,
    officeId: opts.officeId || row.office_id,
    nome: row.acao,
    input: row.input,
    conversationId: row.conversation_id,
    confirmado: true,
    ultimaMensagemUsuario: 'confirmar', // já confirmado pelo clique
  })
}

/** Desfaz ação reversível pelo token (10 min, uso único). */
export async function desfazerAcaoChat(opts: {
  supabase: SupabaseClient
  userId: string
  officeId: string | null
  undoToken: string
}): Promise<ChatAcaoResultado> {
  const log = await obterLogPorUndoToken(
    opts.supabase,
    opts.undoToken,
    opts.userId,
  )
  if (!log || !log.reversivel) {
    return {
      ok: false,
      codigo: 'nao_encontrado',
      mensagem: 'Desfazer indisponível para esta ação.',
    }
  }
  if (log.undo_usado_em) {
    return { ok: false, codigo: 'erro', mensagem: 'Este desfazer já foi usado.' }
  }
  if (
    !log.undo_expires_at ||
    new Date(log.undo_expires_at).getTime() < Date.now()
  ) {
    return {
      ok: false,
      codigo: 'erro',
      mensagem: 'O prazo de 10 minutos para desfazer expirou.',
    }
  }

  const def = obterAcao(log.acao)
  if (!def?.desfazer) {
    return {
      ok: false,
      codigo: 'erro',
      mensagem: 'Esta ação não tem desfazer implementado.',
    }
  }

  const marcada = await marcarUndoUsado(opts.supabase, log.id)
  if (!marcada) {
    return { ok: false, codigo: 'erro', mensagem: 'Desfazer já utilizado.' }
  }

  const ctx: ChatAcaoHandlerCtx = {
    supabase: opts.supabase,
    userId: opts.userId,
    officeId: opts.officeId,
    confirmado: true,
  }

  return def.desfazer(ctx, log.undo_payload || {})
}

/** Converte execução em objeto enxuto para o stream / mapa de cards. */
export function execucaoParaToolResult(exec: ChatAcaoExecucao): Record<string, unknown> {
  if (exec.status === 'pendente') {
    return {
      ui: 'confirmar_acao',
      acao: exec.acao,
      token: exec.token,
      prompt: exec.resumo,
      resumo: exec.resumo,
      expiresAt: exec.expiresAt,
      cota: exec.cota,
      status: 'pending',
    }
  }

  if (exec.status === 'aviso_documento') {
    return {
      ui: 'aviso_documento',
      prompt: exec.mensagem,
      mensagem: exec.mensagem,
      status: 'active',
    }
  }

  if (exec.status === 'bloqueada') {
    return {
      ui: 'resultado_acao',
      acao: exec.acao,
      ok: false,
      prompt: exec.resultado.mensagem,
      mensagem: exec.resultado.mensagem,
      codigo: exec.resultado.codigo,
      dados: exec.resultado.dados ?? null,
      status: 'error',
    }
  }

  return {
    ui: 'resultado_acao',
    acao: exec.acao,
    ok: true,
    prompt: exec.resultado.mensagem,
    mensagem: exec.resultado.mensagem,
    href: exec.resultado.href ?? null,
    hrefLabel: exec.resultado.hrefLabel ?? null,
    dados: exec.resultado.dados ?? null,
    undoToken: exec.undoToken ?? null,
    undoExpiresAt: exec.undoExpiresAt ?? null,
    status: 'done',
  }
}
