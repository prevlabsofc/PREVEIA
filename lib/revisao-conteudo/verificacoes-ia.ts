/**
 * Revisão com IA (Sonnet) — 1 chamada/doc, com cache por hash.
 * Só APONTA: Erro / Atenção / Sugestão. Sem alterar texto. Sem inventar base jurídica.
 */

import Anthropic from '@anthropic-ai/sdk'
import { createHash } from 'crypto'
import { MODELO_PETICAO } from '@/lib/ia/modelos'
import type { PontoRevisao, ResultadoRevisaoIa } from './tipos'

const SYSTEM = `Você revisa documentos jurídicos brasileiros (contratos, procurações, orientações, cartilhas).
Regras:
- NÃO altere o texto. Apenas APONTE problemas.
- NÃO invente base jurídica. Se incerto, diga "verificar".
- Gravidades: erro | atencao | sugestao.
- Foque em: contradições internas, referência cruzada errada, frase incompleta, concordância, termos regionais inadequados.
- Responda SOMENTE JSON válido: {"pontos":[{"gravidade":"erro|atencao|sugestao","titulo":"...","motivo":"...","trecho":"..."}]}
- Máximo 20 pontos. Se nada encontrar, {"pontos":[]}.`

function hashTexto(texto: string): string {
  return createHash('sha256').update(texto).digest('hex')
}

function parsePontos(raw: string): PontoRevisao[] {
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start < 0 || end <= start) return []
  try {
    const obj = JSON.parse(raw.slice(start, end + 1)) as {
      pontos?: Array<Record<string, unknown>>
    }
    const list = Array.isArray(obj.pontos) ? obj.pontos : []
    return list.slice(0, 20).map((p, i) => {
      const g = String(p.gravidade || 'sugestao').toLowerCase()
      const gravidade =
        g === 'erro' || g === 'atencao' || g === 'sugestao' ? g : 'sugestao'
      return {
        id: `ia-${i}`,
        gravidade,
        fonte: 'ia' as const,
        titulo: String(p.titulo || 'Ponto da IA').slice(0, 120),
        motivo: String(p.motivo || 'verificar').slice(0, 500),
        trecho: String(p.trecho || '').slice(0, 200),
        categoria: 'estilo' as const,
      }
    })
  } catch {
    return []
  }
}

export type CacheIa = {
  hash: string
  pontos: PontoRevisao[]
  usage?: ResultadoRevisaoIa['usage']
}

export async function rodarVerificacoesIa(opts: {
  texto: string
  cache?: CacheIa | null
  anthropic?: Anthropic
}): Promise<ResultadoRevisaoIa & { hash: string; fromCache: boolean }> {
  const texto = (opts.texto || '').slice(0, 80_000)
  const hash = hashTexto(texto)
  if (opts.cache?.hash === hash && Array.isArray(opts.cache.pontos)) {
    return {
      pontos: opts.cache.pontos,
      usage: opts.cache.usage,
      hash,
      fromCache: true,
    }
  }

  const client =
    opts.anthropic ||
    new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY || '' })

  if (!process.env.ANTHROPIC_API_KEY) {
    return { pontos: [], hash, fromCache: false }
  }

  const modelo = MODELO_PETICAO
  const msg = await client.messages.create({
    model: modelo,
    max_tokens: 2500,
    system: SYSTEM,
    messages: [
      {
        role: 'user',
        content: `Revise o documento abaixo:\n\n---\n${texto}\n---`,
      },
    ],
  })

  const text = msg.content
    .filter((b) => b.type === 'text')
    .map((b) => (b.type === 'text' ? b.text : ''))
    .join('\n')

  const pontos = parsePontos(text)
  const usage = {
    inputTokens: msg.usage?.input_tokens ?? 0,
    outputTokens: msg.usage?.output_tokens ?? 0,
    modelo,
  }

  return { pontos, usage, hash, fromCache: false }
}

export { hashTexto }
