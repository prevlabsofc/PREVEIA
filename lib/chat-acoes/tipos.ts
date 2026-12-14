import 'server-only'

/**
 * Tipos da estrutura de ações do chat IA Geral (F2-01).
 */

import type { z } from 'zod'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { PermissaoKey } from '@/lib/permissions/can'
import type { TipoCota } from '@/lib/planos/limites'
import type { Database } from '@/lib/supabase/database.types'

export type ChatAcoesSupabase = SupabaseClient<Database>

/** Consumo de cota opcional da ação. */
export type ChatAcaoCota =
  | false
  | true
  | {
      tipo: TipoCota
      quantidade?: number
    }

export type ChatAcaoHandlerCtx = {
  supabase: ChatAcoesSupabase
  userId: string
  officeId: string | null
  conversationId?: string | null
  /** true quando o usuário já clicou em Confirmar no cartão. */
  confirmado: boolean
  /**
   * true quando a última mensagem é «Gerar» / equivalente
   * (após a parada única do Seguro-Defeso).
   */
  pedidoGerar?: boolean
  /** Texto da mensagem atual — prioridade sobre cadastro/rascunho no Seguro-Defeso. */
  ultimaMensagemUsuario?: string | null
}

export type ChatAcaoResultadoOk = {
  ok: true
  /** Mensagem curta para o chat / cartão. */
  mensagem: string
  /** Link opcional (ex.: /clientes/uuid). */
  href?: string | null
  /** Rótulo do link. */
  hrefLabel?: string | null
  /** Dados extras seguros para a IA (sem PII sensível). */
  dados?: Record<string, unknown>
  /** Payload mínimo para desfazer (só se a ação for reversível). */
  undoPayload?: Record<string, unknown> | null
}

export type ChatAcaoResultadoErro = {
  ok: false
  codigo:
    | 'sem_permissao'
    | 'validacao'
    | 'rate_limit'
    | 'confirmacao_necessaria'
    | 'documento_instrucoes'
    | 'nao_encontrado'
    | 'unauthorized'
    | 'erro'
  mensagem: string
  /** Payload mínimo para UI (ex.: retry Seguro-Defeso) — sem PII extra. */
  dados?: Record<string, unknown>
}

export type ChatAcaoResultado = ChatAcaoResultadoOk | ChatAcaoResultadoErro

export type ChatAcaoDefinicao<TSchema extends z.ZodType = z.ZodType> = {
  nome: string
  /** Descrição para a IA (Anthropic tool description). */
  descricao: string
  schema: TSchema
  /**
   * JSON Schema Anthropic opcional (ex.: derivado do formulário).
   * Se ausente, deriva de `schema` via Zod → JSON Schema.
   */
  inputSchemaAnthropic?: Record<string, unknown>
  /** null = qualquer membro autenticado do escritório. */
  permissao: PermissaoKey | null
  /**
   * true = nunca executa direto; cria ação pendente + cartão Confirmar/Cancelar.
   * Ações que apagam, alteram ou consomem cota devem ser true.
   */
  precisaConfirmacao: boolean
  consomeCota: ChatAcaoCota
  reversivel: boolean
  handler: (
    ctx: ChatAcaoHandlerCtx,
    input: z.infer<TSchema>,
  ) => Promise<ChatAcaoResultado>
  /** Handler opcional de desfazer (10 min). */
  desfazer?: (
    ctx: ChatAcaoHandlerCtx,
    payload: Record<string, unknown>,
  ) => Promise<ChatAcaoResultado>
  /** Texto humano do que vai acontecer (cartão de confirmação). */
  resumoConfirmacao?: (input: z.infer<TSchema>) => string
}

/** Resposta do pipeline de execução (inclui UI cards). */
export type ChatAcaoExecucao =
  | {
      status: 'executada'
      acao: string
      resultado: ChatAcaoResultadoOk
      logId?: string | null
      undoToken?: string | null
      undoExpiresAt?: string | null
      ui: 'resultado_acao'
    }
  | {
      status: 'pendente'
      acao: string
      token: string
      resumo: string
      expiresAt: string
      cota?: {
        tipo: TipoCota
        quantidade: number
        usado: number
        limite: number
      } | null
      ui: 'confirmar_acao'
    }
  | {
      status: 'bloqueada'
      acao: string
      resultado: ChatAcaoResultadoErro
      ui: 'resultado_acao' | null
    }
  | {
      status: 'aviso_documento'
      mensagem: string
      ui: 'aviso_documento'
    }

export const CHAT_ACOES_PENDENTE_TTL_MS = 10 * 60 * 1000
export const CHAT_ACOES_UNDO_TTL_MS = 10 * 60 * 1000
export const CHAT_ACOES_RATE_MAX = 20
export const CHAT_ACOES_RATE_JANELA_MS = 60 * 1000
