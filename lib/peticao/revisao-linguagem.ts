/**
 * Revisão ortográfica + linguagem jurídica formal nos textos livres.
 * PROIBIDO alterar fatos, datas, números, nomes, valores, NB, protocolos,
 * citações legais e o sentido. Entrevista: só ortografia/pontuação.
 */

import Anthropic from '@anthropic-ai/sdk'
import { MODELO_PETICAO } from '@/lib/ia/modelos'
import { blocoCacheavel, headersCacheEstendido } from '@/lib/ia/cache'

export type AjusteLinguagem = {
  antes: string
  depois: string
}

export type ResultadoRevisaoLinguagem = {
  textos: Record<string, string>
  ajustes: AjusteLinguagem[]
}

export type EntradaRevisaoLinguagem = {
  /** Textos livres a formalizar (fatos, teses, síntese, histórico, instruções…). */
  livres: Record<string, string>
  /** Perguntas/respostas da entrevista — só ortografia, sem formalizar. */
  entrevista?: Record<string, string>
}

const SYSTEM = `Você revisa textos de petições previdenciárias brasileiras.

PARA TEXTOS LIVRES (fatos, histórico, teses, síntese, instruções, observações):
- Corrija ortografia, acentuação, concordância, pontuação e maiúsculas.
- Troque registro coloquial por linguagem jurídica formal
  (ex.: "roça" → "lavoura/atividade rural", "pra" → "para",
  "o INSS negou" → "a autarquia indeferiu").
- PROIBIDO alterar fatos, datas, números, nomes, valores, NB, protocolos,
  citações legais e o sentido do que foi dito.
- Nunca invente conteúdo.

PARA ENTREVISTA (transcrição do cliente):
- Corrija SOMENTE ortografia e pontuação.
- Mantenha as palavras do cliente. NÃO formalize.

Responda APENAS com JSON válido:
{
  "livres": { "chave": "texto revisado", ... },
  "entrevista": { "chave": "texto revisado", ... },
  "ajustes": [{ "antes": "trecho curto", "depois": "trecho curto" }]
}
"ajustes" lista só mudanças relevantes (máx. 20), resumidas.`

function parseJson(raw: string): {
  livres?: Record<string, string>
  entrevista?: Record<string, string>
  ajustes?: AjusteLinguagem[]
} {
  const limpo = raw
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()
  try {
    return JSON.parse(limpo) as {
      livres?: Record<string, string>
      entrevista?: Record<string, string>
      ajustes?: AjusteLinguagem[]
    }
  } catch {
    return {}
  }
}

function soNaoVazios(m: Record<string, string> | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  if (!m) return out
  for (const [k, v] of Object.entries(m)) {
    if (String(v || '').trim()) out[k] = String(v)
  }
  return out
}

/**
 * Revisa textos livres (+ entrevista opcional) via IA.
 * Se a IA falhar, devolve os originais sem ajustes.
 */
export async function revisarLinguagemPeticao(
  anthropic: Anthropic,
  entrada: EntradaRevisaoLinguagem,
): Promise<ResultadoRevisaoLinguagem> {
  const livres = soNaoVazios(entrada.livres)
  const entrevista = soNaoVazios(entrada.entrevista)
  if (!Object.keys(livres).length && !Object.keys(entrevista).length) {
    return { textos: {}, ajustes: [] }
  }

  try {
    const stream = anthropic.messages.stream(
      {
        model: MODELO_PETICAO,
        max_tokens: 6000,
        system: [blocoCacheavel(SYSTEM)],
        messages: [
          {
            role: 'user',
            content: JSON.stringify({ livres, entrevista }),
          },
        ],
      },
      { headers: headersCacheEstendido() },
    )

    let raw = ''
    stream.on('text', (d: string) => {
      raw += d
    })
    const final = await stream.finalMessage()
    if (!raw && Array.isArray(final.content)) {
      raw = final.content
        .filter((b) => b.type === 'text')
        .map((b) => ('text' in b ? b.text : ''))
        .join('')
    }

    const parsed = parseJson(raw)
    const textos: Record<string, string> = { ...livres, ...entrevista }
    if (parsed.livres) {
      for (const [k, v] of Object.entries(parsed.livres)) {
        if (k in livres && String(v || '').trim()) textos[k] = String(v).trim()
      }
    }
    if (parsed.entrevista) {
      for (const [k, v] of Object.entries(parsed.entrevista)) {
        if (k in entrevista && String(v || '').trim()) textos[k] = String(v).trim()
      }
    }
    const ajustes = Array.isArray(parsed.ajustes)
      ? parsed.ajustes
          .filter(
            (a) =>
              a &&
              String(a.antes || '').trim() &&
              String(a.depois || '').trim() &&
              String(a.antes) !== String(a.depois),
          )
          .slice(0, 20)
          .map((a) => ({
            antes: String(a.antes).trim().slice(0, 120),
            depois: String(a.depois).trim().slice(0, 120),
          }))
      : []

    return { textos, ajustes }
  } catch {
    return { textos: { ...livres, ...entrevista }, ajustes: [] }
  }
}

/** Heurística local (sem IA) para casos simples / fallback. */
export function formalizarHeuristico(texto: string): string {
  let t = String(texto || '')
  const pares: [RegExp, string][] = [
    [/\bpra\b/gi, 'para'],
    [/\bpro\b/gi, 'para o'],
    [/\broça\b/gi, 'lavoura'],
    [/\bo INSS negou\b/gi, 'a autarquia indeferiu'],
    [/\bo INSS negou\b/gi, 'a autarquia indeferiu'],
    [/\bINSS negou\b/gi, 'a autarquia indeferiu'],
    [/\btá\b/gi, 'está'],
    [/\btava\b/gi, 'estava'],
    [/\bnum\b/gi, 'em um'],
    [/\bnuma\b/gi, 'em uma'],
  ]
  for (const [re, sub] of pares) t = t.replace(re, sub)
  return t
}
