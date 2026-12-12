import 'server-only'

/**
 * Aplica correções aprovadas via /api/peticao-ajustar-trecho e grava nova edição.
 */

import type { ChatAcoesSupabase } from '@/lib/chat-acoes/tipos'
import { chamarRotaPeticaoJson } from '@/lib/chat-acoes/peticoes/api'
import type { PontoAnalisePeticao } from '@/lib/chat-acoes/peticoes/analisar'
import {
  carregarDocumentoPeticao,
  edicoesPosGeracao,
  salvarConteudoPeticao,
} from '@/lib/chat-acoes/peticoes/documento'

export type ModoCorrecaoPeticao = 'todos' | 'escolher' | 'manter'

export async function corrigirPeticaoPeloChat(
  supabase: ChatAcoesSupabase,
  opts: {
    userId: string
    officeId: string | null
    documentId: string
    modo: ModoCorrecaoPeticao
    /** Índices 1-based quando modo=escolher. */
    indices?: number[] | null
    pontos: PontoAnalisePeticao[]
  },
): Promise<
  | {
      ok: true
      documentId: string
      aplicados: number
      mensagem: string
    }
  | { ok: false; codigo: 'validacao' | 'nao_encontrado' | 'erro'; mensagem: string }
> {
  if (opts.modo === 'manter') {
    return {
      ok: true,
      documentId: opts.documentId,
      aplicados: 0,
      mensagem: 'Mantive a petição como está — nenhuma correção aplicada.',
    }
  }

  if (!opts.pontos.length) {
    return {
      ok: false,
      codigo: 'validacao',
      mensagem:
        'Não há pontos de correção na memória. Rode analisar_peticao antes ou envie os trechos.',
    }
  }

  let selecionados = opts.pontos
  if (opts.modo === 'escolher') {
    const idxs = (opts.indices || [])
      .map((n) => Number(n))
      .filter((n) => Number.isFinite(n) && n >= 1)
    if (!idxs.length) {
      return {
        ok: false,
        codigo: 'validacao',
        mensagem: 'Informe os números dos pontos a corrigir (ex.: 1,3,5).',
      }
    }
    selecionados = opts.pontos.filter((p) => idxs.includes(p.indice))
    if (!selecionados.length) {
      return {
        ok: false,
        codigo: 'validacao',
        mensagem: 'Nenhum dos números informados corresponde aos pontos da análise.',
      }
    }
  }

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

  let texto = carregado.doc.content
  let aplicados = 0
  const falhas: string[] = []

  for (const ponto of selecionados) {
    const trechoAtual = ponto.atual.trim()
    if (!trechoAtual) {
      falhas.push(`#${ponto.indice} sem trecho atual`)
      continue
    }
    if (!texto.includes(trechoAtual)) {
      falhas.push(`#${ponto.indice} trecho não encontrado no texto atual`)
      continue
    }

    const instrucao = ponto.proposto.trim()
      ? `Reescreva o trecho corrigindo o problema “${ponto.titulo}”. Preferência de texto proposto:\n${ponto.proposto}`
      : `Reescreva o trecho corrigindo: ${ponto.titulo || ponto.descricao || 'erro apontado na análise'}.`

    const api = await chamarRotaPeticaoJson<{ trecho?: string; texto?: string }>({
      supabase,
      path: '/api/peticao-ajustar-trecho',
      body: {
        trecho: trechoAtual,
        instrucao,
        contextoMinimo: texto.slice(0, 3500),
        agentType: carregado.doc.agentType,
      },
    })

    if (!api.ok) {
      falhas.push(`#${ponto.indice} ${api.mensagem}`)
      continue
    }

    const novoTrecho = String(api.data.trecho || api.data.texto || '').trim()
    if (!novoTrecho) {
      falhas.push(`#${ponto.indice} resposta vazia do ajuste`)
      continue
    }

    texto = texto.replace(trechoAtual, novoTrecho)
    aplicados += 1
  }

  if (aplicados === 0) {
    return {
      ok: false,
      codigo: 'erro',
      mensagem:
        falhas.length > 0
          ? `Nenhuma correção aplicada. ${falhas.slice(0, 3).join('; ')}`
          : 'Nenhuma correção aplicada.',
    }
  }

  const edicoes = await edicoesPosGeracao(supabase, opts.documentId)
  const salvo = await salvarConteudoPeticao(supabase, {
    documentId: opts.documentId,
    content: texto,
    edicoesAnteriores: edicoes,
  })
  if (!salvo.ok) {
    return { ok: false, codigo: 'erro', mensagem: salvo.mensagem }
  }

  const avisoFalhas =
    falhas.length > 0 ? ` Pendências: ${falhas.slice(0, 3).join('; ')}.` : ''

  return {
    ok: true,
    documentId: opts.documentId,
    aplicados,
    mensagem: `Apliquei ${aplicados} correção(ões) e salvei nova edição do documento.${avisoFalhas}`,
  }
}
