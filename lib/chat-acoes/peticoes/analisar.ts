import 'server-only'

/**
 * Análise de petição via /api/peticao-assistente e formatação da resposta.
 */

import type { AvaliacaoPeca } from '@/lib/ia/avaliacao-peca'
import type { ChatAcoesSupabase } from '@/lib/chat-acoes/tipos'
import { chamarRotaPeticaoJson } from '@/lib/chat-acoes/peticoes/api'
import {
  carregarDocumentoPeticao,
  type DocumentoPeticaoChat,
} from '@/lib/chat-acoes/peticoes/documento'
import {
  carregarResumosAnexos,
  montarBlocoResumosAnexos,
} from '@/lib/chat-acoes/peticoes/anexos'

export type PontoAnalisePeticao = {
  indice: number
  titulo: string
  descricao: string
  atual: string
  proposto: string
}

export type ResultadoAnalisePeticao = {
  documento: DocumentoPeticaoChat
  pontos: PontoAnalisePeticao[]
  mensagemIa: string
  textoResposta: string
}

const PROMPT_ANALISE = `Analise esta petição previdenciária e aponte, de forma objetiva:
1) erros de português / concordância;
2) citações legais ou jurisprudenciais problemáticas;
3) desencontro entre fatos narrados e pedidos;
4) possível lei/súmula/entendimento desatualizado.

Para CADA ponto, devolva uma alteração com:
- "titulo": rótulo curto (ex.: "Português — parágrafo 3")
- "atual": trecho EXATO do texto a corrigir
- "proposto": trecho corrigido/aprimorado

Se não houver problemas em alguma categoria, não invente. Máximo 8 alterações.`

export async function analisarPeticaoPeloChat(
  supabase: ChatAcoesSupabase,
  opts: {
    userId: string
    officeId: string | null
    documentId: string
    conversationId?: string | null
    textoLivre?: string | null
  },
): Promise<
  | { ok: true; resultado: ResultadoAnalisePeticao }
  | { ok: false; codigo: 'nao_encontrado' | 'validacao' | 'erro'; mensagem: string }
> {
  let texto = (opts.textoLivre || '').trim()
  let doc: DocumentoPeticaoChat | null = null

  if (opts.documentId.trim()) {
    const carregado = await carregarDocumentoPeticao(supabase, {
      userId: opts.userId,
      officeId: opts.officeId,
      documentId: opts.documentId,
    })
    if (!carregado.ok) {
      return {
        ok: false,
        codigo: carregado.codigo,
        mensagem: carregado.mensagem,
      }
    }
    doc = carregado.doc
    if (!texto) texto = doc.content
  }

  if (!texto.trim()) {
    return {
      ok: false,
      codigo: 'validacao',
      mensagem:
        'Informe o document_id da petição (ou cole o texto) para analisar.',
    }
  }

  if (!doc) {
    doc = {
      id: opts.documentId || '',
      title: null,
      content: texto,
      agentType: null,
      clientId: null,
      clientName: null,
      formData: null,
      revisaoStatus: null,
      lawyerId: null,
    }
  }

  const resumos = await carregarResumosAnexos(supabase, {
    conversationId: opts.conversationId,
    clientId: doc.clientId,
  })
  const anexosBloco = montarBlocoResumosAnexos(resumos)

  const dadosCaso: Record<string, unknown> = {
    ...(doc.formData || {}),
    clientName: doc.clientName,
    agentType: doc.agentType,
    anexosResumo: anexosBloco || undefined,
  }

  const api = await chamarRotaPeticaoJson<{
    mensagem?: string
    alteracoes?: Array<{ titulo?: string; atual?: string; proposto?: string }>
  }>({
    supabase,
    path: '/api/peticao-assistente',
    body: {
      mensagem: PROMPT_ANALISE,
      textoPeticao: texto,
      dadosCaso,
      historico: [],
    },
  })

  if (!api.ok) {
    return { ok: false, codigo: 'erro', mensagem: api.mensagem }
  }

  const alteracoes = Array.isArray(api.data.alteracoes) ? api.data.alteracoes : []
  const pontos: PontoAnalisePeticao[] = alteracoes
    .map((a, i) => ({
      indice: i + 1,
      titulo: String(a.titulo || `Ponto ${i + 1}`).trim() || `Ponto ${i + 1}`,
      descricao: String(a.titulo || '').trim(),
      atual: String(a.atual || ''),
      proposto: String(a.proposto || ''),
    }))
    .filter((p) => p.atual.trim() || p.proposto.trim())

  const lista =
    pontos.length === 0
      ? 'Não encontrei pontos objetivos de correção nesta leitura.'
      : pontos
          .map(
            (p) =>
              `${p.indice}. ${p.titulo}${
                p.atual
                  ? `\n   Trecho: “${p.atual.slice(0, 160)}${p.atual.length > 160 ? '…' : ''}”`
                  : ''
              }`,
          )
          .join('\n')

  const pergunta =
    pontos.length > 0
      ? '\n\nPosso corrigir esses pontos?\nOpções: Corrigir todos / Escolher (informe os números) / Manter como está.'
      : ''

  const intro = api.data.mensagem?.trim()
    ? `${api.data.mensagem.trim()}\n\n`
    : ''

  return {
    ok: true,
    resultado: {
      documento: doc,
      pontos,
      mensagemIa: String(api.data.mensagem || ''),
      textoResposta: `${intro}${lista}${pergunta}`.trim(),
    },
  }
}

/** Formata avaliação/julgamento (peticao-avaliar) para o chat. */
export function formatarAvaliacaoParaChat(avaliacao: AvaliacaoPeca): string {
  const criterios = (avaliacao.criterios || [])
    .map((c) => `• ${c.label}: ${fmtNota(c.nota)}${c.comentario ? ` — ${c.comentario}` : ''}`)
    .join('\n')

  const linhas = [
    `Nota geral: ${fmtNota(avaliacao.notaGeral)} (${avaliacao.forcaGeral})`,
    avaliacao.justificativaForca
      ? `Comentário: ${avaliacao.justificativaForca.slice(0, 400)}`
      : null,
    criterios ? `Por critério:\n${criterios}` : null,
  ].filter(Boolean)

  return linhas.join('\n')
}

function fmtNota(n: number): string {
  return n.toLocaleString('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })
}
