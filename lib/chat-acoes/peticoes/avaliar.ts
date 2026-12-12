import 'server-only'

/**
 * Avaliação / julgamento via /api/peticao-avaliar.
 */

import {
  detectaPedidoAvaliacao,
  type AvaliacaoPeca,
  type ModoAvaliacao,
} from '@/lib/ia/avaliacao-peca'
import type { ChatAcoesSupabase } from '@/lib/chat-acoes/tipos'
import { chamarRotaPeticaoJson } from '@/lib/chat-acoes/peticoes/api'
import { formatarAvaliacaoParaChat } from '@/lib/chat-acoes/peticoes/analisar'
import {
  carregarResumosAnexos,
  montarBlocoResumosAnexos,
} from '@/lib/chat-acoes/peticoes/anexos'
import { carregarDocumentoPeticao } from '@/lib/chat-acoes/peticoes/documento'

export function resolverModoAvaliacao(
  modoRaw?: string | null,
  mensagem?: string | null,
): ModoAvaliacao {
  const m = String(modoRaw || '').trim().toLowerCase()
  if (m === 'juiz' || m === 'inss' || m === 'avaliar') return m
  return detectaPedidoAvaliacao(String(mensagem || '')) || 'avaliar'
}

export async function avaliarPeticaoPeloChat(
  supabase: ChatAcoesSupabase,
  opts: {
    userId: string
    officeId: string | null
    documentId: string
    modo?: string | null
    mensagem?: string | null
    conversationId?: string | null
  },
): Promise<
  | {
      ok: true
      avaliacao: AvaliacaoPeca
      mensagem: string
      documentId: string
    }
  | { ok: false; codigo: 'validacao' | 'nao_encontrado' | 'erro'; mensagem: string }
> {
  const documentId = opts.documentId.trim()
  if (!documentId) {
    return {
      ok: false,
      codigo: 'validacao',
      mensagem: 'Informe o document_id da petição para avaliar/julgar.',
    }
  }

  const carregado = await carregarDocumentoPeticao(supabase, {
    userId: opts.userId,
    officeId: opts.officeId,
    documentId,
  })
  if (!carregado.ok) {
    return {
      ok: false,
      codigo: carregado.codigo,
      mensagem: carregado.mensagem,
    }
  }

  const modo = resolverModoAvaliacao(opts.modo, opts.mensagem)
  const resumos = await carregarResumosAnexos(supabase, {
    conversationId: opts.conversationId,
    clientId: carregado.doc.clientId,
  })
  const anexosTexto = montarBlocoResumosAnexos(resumos)

  const api = await chamarRotaPeticaoJson<{
    avaliacao?: AvaliacaoPeca
    comparacao?: string | null
    error?: string
  }>({
    supabase,
    path: '/api/peticao-avaliar',
    body: {
      documentId,
      textoPeticao: carregado.doc.content,
      agentType: carregado.doc.agentType,
      dadosCaso: carregado.doc.formData || {},
      anexosTexto: anexosTexto || undefined,
      modo,
      mensagem: opts.mensagem || undefined,
      salvar: true,
    },
  })

  if (!api.ok) {
    return { ok: false, codigo: 'erro', mensagem: api.mensagem }
  }

  const avaliacao = api.data.avaliacao
  if (!avaliacao) {
    return {
      ok: false,
      codigo: 'erro',
      mensagem: 'A avaliação não retornou notas. Tente de novo.',
    }
  }

  const comparacao = api.data.comparacao
    ? `\n${api.data.comparacao}`
    : ''
  const rotulo =
    modo === 'juiz' ? 'Visão do juiz' : modo === 'inss' ? 'Visão do INSS' : 'Avaliação'

  return {
    ok: true,
    avaliacao,
    documentId,
    mensagem: `${rotulo} — ${formatarAvaliacaoParaChat(avaliacao)}${comparacao}`,
  }
}
