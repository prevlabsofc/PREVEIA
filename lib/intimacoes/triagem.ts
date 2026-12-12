/**
 * Triagem de intimação com Haiku — só resume; o prazo é calculado em código.
 */

import Anthropic from '@anthropic-ai/sdk'
import type { ComunicacaoDjen } from '@/lib/djen'
import { MODELO_AUX } from '@/lib/ia/modelos'
import { headersCacheEstendido } from '@/lib/ia/cache'
import { inferirPrazoPorTipo } from './calcular-prazo'
import type { ContagemPrazoIntimacao, TriagemIntimacao } from './tipos'

const SYSTEM = `Você resume intimações/citações judiciais brasileiras publicadas no DJEN.
Responda SOMENTE JSON válido (sem markdown):
{
  "tipoAto": "citação|intimação|despacho|sentença|acórdão|outro (curto)",
  "processo": "número do processo se aparecer, senão vazio",
  "pedido": "o que é pedido/determinado à parte ou advogado (1-2 frases)",
  "resumo": "resumo em até 280 caracteres",
  "prazoDiasSugerido": número inteiro típico do ato (ex. 15),
  "contagemSugerida": "uteis" ou "corridos"
}
Não invente prazo se o teor não indicar — use o padrão processual usual.
Não calcule a data de vencimento (isso é feito em código).`

function fallbackTriagem(c: ComunicacaoDjen): TriagemIntimacao {
  const inferido = inferirPrazoPorTipo({
    tipoComunicacao: c.tipoComunicacao,
    tipoDocumento: c.tipoDocumento,
    resumo: c.resumo,
  })
  const pedido = c.resumo?.slice(0, 220) || 'Teor não disponível no resumo do DJEN.'
  return {
    tipoAto: c.tipoComunicacao || 'Comunicação',
    processo: c.numeroProcessoFormatado || c.numeroProcesso,
    pedido,
    resumo: `${c.tipoComunicacao}${c.tipoDocumento ? ` — ${c.tipoDocumento}` : ''}`.trim().slice(0, 280),
    prazoDiasSugerido: inferido.dias,
    contagemSugerida: inferido.contagem,
  }
}

function parseJsonTriagem(text: string): Partial<TriagemIntimacao> | null {
  const raw = text.trim()
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    const parsed: unknown = JSON.parse(raw.slice(start, end + 1))
    if (!parsed || typeof parsed !== 'object') return null
    return parsed as Partial<TriagemIntimacao>
  } catch {
    return null
  }
}

function normalizarContagem(v: unknown): ContagemPrazoIntimacao {
  return v === 'corridos' ? 'corridos' : 'uteis'
}

export async function triarIntimacaoComHaiku(
  comunicacao: ComunicacaoDjen,
  opts?: { anthropic?: Anthropic; pularIa?: boolean },
): Promise<TriagemIntimacao> {
  if (opts?.pularIa || !process.env.ANTHROPIC_API_KEY) {
    return fallbackTriagem(comunicacao)
  }

  const anthropic = opts?.anthropic || new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  const user = `Tribunal: ${comunicacao.tribunal || '—'}
Órgão: ${comunicacao.orgao || '—'}
Classe: ${comunicacao.classe || '—'}
Tipo comunicação: ${comunicacao.tipoComunicacao}
Tipo documento: ${comunicacao.tipoDocumento || '—'}
Processo: ${comunicacao.numeroProcessoFormatado || comunicacao.numeroProcesso}
Disponibilização: ${comunicacao.dataDisponibilizacao}
Teor (resumo DJEN):
${(comunicacao.resumo || '').slice(0, 3500)}`

  try {
    const result = await anthropic.messages.create(
      {
        model: MODELO_AUX,
        max_tokens: 600,
        temperature: 0.1,
        system: SYSTEM,
        messages: [{ role: 'user', content: user }],
      },
      { headers: headersCacheEstendido() },
    )

    const text =
      result.content
        .filter((b) => b.type === 'text')
        .map((b) => ('text' in b ? b.text : ''))
        .join('')
        .trim() || ''

    const parsed = parseJsonTriagem(text)
    if (!parsed) return fallbackTriagem(comunicacao)

    const base = fallbackTriagem(comunicacao)
    const dias =
      typeof parsed.prazoDiasSugerido === 'number' && Number.isFinite(parsed.prazoDiasSugerido)
        ? Math.max(0, Math.min(90, Math.floor(parsed.prazoDiasSugerido)))
        : base.prazoDiasSugerido

    return {
      tipoAto: String(parsed.tipoAto || base.tipoAto).slice(0, 80),
      processo: String(parsed.processo || base.processo).slice(0, 40),
      pedido: String(parsed.pedido || base.pedido).slice(0, 500),
      resumo: String(parsed.resumo || base.resumo).slice(0, 280),
      prazoDiasSugerido: dias,
      contagemSugerida: normalizarContagem(parsed.contagemSugerida),
    }
  } catch (e) {
    console.warn(
      '[intimacoes/triagem] Haiku falhou, usando heurística:',
      e instanceof Error ? e.message : e,
    )
    return fallbackTriagem(comunicacao)
  }
}
