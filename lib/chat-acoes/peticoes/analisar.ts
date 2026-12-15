import 'server-only'

/**
 * Análise de petição via /api/peticao-assistente e formatação da resposta.
 * Correções de forma são aplicadas automaticamente; mérito fica como sugestão.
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

export type CategoriaPontoAnalise = 'forma' | 'merito'

export type PontoAnalisePeticao = {
  indice: number
  titulo: string
  descricao: string
  atual: string
  proposto: string
  categoria: CategoriaPontoAnalise
}

export type ResultadoAnalisePeticao = {
  documento: DocumentoPeticaoChat
  pontos: PontoAnalisePeticao[]
  pontosForma: PontoAnalisePeticao[]
  pontosMerito: PontoAnalisePeticao[]
  mensagemIa: string
  textoResposta: string
}

const PROMPT_ANALISE = `Analise esta petição previdenciária e aponte alterações objetivas.

Classifique CADA ponto em:
- "forma": ortografia, concordância, gênero, numeração, coerência de nomes/CPF/datas, linguagem formal (pode aplicar automaticamente)
- "merito": tese jurídica, pedidos, fundamentação, estratégia (só sugestão)

Para CADA ponto, devolva:
- "titulo": rótulo curto
- "categoria": "forma" | "merito"
- "atual": trecho EXATO a corrigir
- "proposto": trecho corrigido/aprimorado

Se não houver problemas, não invente. Máximo 10 alterações.`

function classificarCategoria(
  raw: string | undefined,
  titulo: string,
): CategoriaPontoAnalise {
  const t = `${raw || ''} ${titulo}`.toLowerCase()
  if (
    /m[eé]rito|tese|pedido|fundament|estrat[eé]gia|jurisprud|s[uú]mula|prova|direito material/.test(
      t,
    )
  ) {
    return 'merito'
  }
  if (
    /forma|portugu|concord|ortograf|g[eê]nero|numera|linguagem|formal|nome|cpf|data|coer[eê]ncia/.test(
      t,
    )
  ) {
    return 'forma'
  }
  // Default: forma (auto-aplicável) se parecer correção textual curta
  return /m[eé]rito/.test(t) ? 'merito' : 'forma'
}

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
        'Informe o document_id da petição (ou cole/anexe o texto) para analisar.',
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
    alteracoes?: Array<{
      titulo?: string
      atual?: string
      proposto?: string
      categoria?: string
    }>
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
    .map((a, i) => {
      const titulo = String(a.titulo || `Ponto ${i + 1}`).trim() || `Ponto ${i + 1}`
      return {
        indice: i + 1,
        titulo,
        descricao: titulo,
        atual: String(a.atual || ''),
        proposto: String(a.proposto || ''),
        categoria: classificarCategoria(a.categoria, titulo),
      }
    })
    .filter((p) => p.atual.trim() || p.proposto.trim())

  const pontosForma = pontos.filter((p) => p.categoria === 'forma')
  const pontosMerito = pontos.filter((p) => p.categoria === 'merito')

  const listaForma =
    pontosForma.length === 0
      ? 'Nenhuma correção de forma necessária.'
      : pontosForma
          .map(
            (p) =>
              `${p.indice}. ${p.titulo}${
                p.atual
                  ? `\n   Antes: “${p.atual.slice(0, 120)}${p.atual.length > 120 ? '…' : ''}”`
                  : ''
              }${
                p.proposto
                  ? `\n   Depois: “${p.proposto.slice(0, 120)}${p.proposto.length > 120 ? '…' : ''}”`
                  : ''
              }`,
          )
          .join('\n')

  const listaMerito =
    pontosMerito.length === 0
      ? ''
      : `\n\nSugestões de mérito (${pontosMerito.length}):\n` +
        pontosMerito
          .map(
            (p) =>
              `${p.indice}. ${p.titulo}${
                p.proposto
                  ? `\n   Proposta: “${p.proposto.slice(0, 160)}${p.proposto.length > 160 ? '…' : ''}”`
                  : ''
              }`,
          )
          .join('\n')

  const intro = api.data.mensagem?.trim()
    ? `${api.data.mensagem.trim()}\n\n`
    : ''

  const textoResposta =
    `${intro}Correções de forma:\n${listaForma}${listaMerito}`.trim()

  return {
    ok: true,
    resultado: {
      documento: doc,
      pontos,
      pontosForma,
      pontosMerito,
      mensagemIa: String(api.data.mensagem || ''),
      textoResposta,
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
