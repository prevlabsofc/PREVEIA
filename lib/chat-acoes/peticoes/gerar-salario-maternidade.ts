import 'server-only'

import { randomUUID } from 'node:crypto'

/**
 * Gera peticao de Salario-Maternidade pelo chat — mesmo /api/gerar-documento.
 */

import type { ChatAcoesSupabase } from '@/lib/chat-acoes/tipos'
import { chamarGerarDocumento } from '@/lib/chat-acoes/peticoes/api'
import {
  prepararGeracaoSalarioMaternidadeChat,
  type FaltanteSm,
  type InputPrepararSmChat,
} from '@/lib/salario-maternidade/preparar-chat'

export type InputGerarPeticaoSm = InputPrepararSmChat
export type { FaltanteSm }

export async function gerarPeticaoSalarioMaternidadePeloChat(
  supabase: ChatAcoesSupabase,
  opts: {
    input: InputGerarPeticaoSm
    userId: string
    conversationId?: string | null
    pedidoGerar?: boolean
  },
): Promise<
  | {
      ok: true
      status: 'faltando'
      mensagem: string
      faltantes: FaltanteSm[]
      rascunho: Record<string, string>
      agentType: string
      perguntarFolha?: boolean
    }
  | {
      ok: true
      status: 'gerado'
      documentId: string | null
      title: string
      agentType: string
      formData: Record<string, string>
      mensagem: string
      hrefResultado: string
    }
  | {
      ok: false
      codigo: 'validacao' | 'erro' | 'unauthorized'
      mensagem: string
    }
> {
  const prep = prepararGeracaoSalarioMaternidadeChat(opts.input, {
    pedidoGerar: opts.pedidoGerar,
  })

  if (prep.status === 'parada') {
    return {
      ok: true,
      status: 'faltando',
      mensagem: prep.mensagem,
      faltantes: prep.faltantes,
      rascunho: prep.rascunho,
      agentType: prep.agentType,
      perguntarFolha: prep.perguntarFolha,
    }
  }

  const merged = prep.form
  const geracaoChave = randomUUID()
  const formComChave = { ...merged, _geracao_chave: geracaoChave }
  const gerado = await chamarGerarDocumento({
    supabase,
    userId: opts.userId,
    body: {
      agentType: prep.agentType,
      geracaoChave,
      formData: formComChave,
      clientId: opts.input.cliente_id?.trim() || null,
      clientName:
        opts.input.cliente_nome?.trim() || merged.nome?.trim() || null,
      usarMemoria: false,
      ignorarAvisos: true,
      cienciaAlertas: true,
    },
  })

  if (!gerado.ok) {
    const codigo =
      gerado.codigo === 'unauthorized' ? 'unauthorized' : 'erro'
    return {
      ok: false,
      codigo,
      mensagem:
        codigo === 'unauthorized'
          ? 'Sessao expirada. Faca login de novo.'
          : 'Nao consegui gerar a peticao. Tente de novo.',
    }
  }

  const documentId = gerado.documentId
  const title =
    gerado.title ||
    `Salario-Maternidade — ${merged.nome || 'Cliente'}`.trim()

  return {
    ok: true,
    status: 'gerado',
    documentId,
    title,
    agentType: prep.agentType,
    formData: merged,
    mensagem: 'Peticao de Salario-Maternidade pronta',
    hrefResultado: documentId ? `/documentos/${documentId}` : '/documentos',
  }
}
