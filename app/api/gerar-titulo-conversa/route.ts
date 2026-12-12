import Anthropic from '@anthropic-ai/sdk'
import { rateLimit } from '@/lib/rateLimit'
import {
  ehTituloProvisorio,
  inferirTituloDaConversa,
  limitarTitulo,
  tituloBusca,
  tituloDuvidaHeuristico,
  tituloPeticao,
  encurtarTituloAgente,
  type ConversationType,
} from '@/lib/ia/titulo-conversa'
import type { IaMessage } from '@/lib/ia-message'
import { MODELO_AUX } from '@/lib/ia/modelos'
import { headersCacheEstendido, montarSystemComCache1h } from '@/lib/ia/cache'
import { registrarIaUsage, usageDeRespostaAnthropic } from '@/lib/ia/usage'

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })

export const runtime = 'nodejs'

const SYSTEM = `Você nomeia conversas de um assistente jurídico previdenciário brasileiro (PrevEIA/Marple).

Gere um título curto que resuma o tema central da dúvida.

Regras:
- Português brasileiro, sem aspas, sem ponto final.
- Máximo 8 palavras (ex.: "Carência do BPC/LOAS").
- Não escreva prefixos como "Título:" nem explicações.
- NUNCA use "Nova conversa", "Gerar petição" ou "Petição gerada".
- Responda apenas com o título.`

function normalizarTituloDuvida(bruto: string): string {
  const limpo = bruto
    .trim()
    .split('\n')[0]
    .replace(/^\s*t[íi]tulo\s*:\s*/i, '')
    .replace(/^["'“”‘’`*\s]+|["'“”‘’`*\s]+$/g, '')
    .replace(/[.:;,]+$/, '')
    .trim()

  if (!limpo || ehTituloProvisorio(limpo)) return ''
  return limitarTitulo(limpo.split(/\s+/).slice(0, 8).join(' '), 56)
}

export async function POST(req: Request) {
  try {
    const ip = req.headers.get('x-forwarded-for') || 'unknown'
    if (!rateLimit(ip, 30, 60000)) {
      return Response.json({ error: 'Muitas requisições. Tente novamente em 1 minuto.' }, { status: 429 })
    }

    const body = await req.json()
    const pergunta = typeof body.pergunta === 'string' ? body.pergunta : ''
    const resposta = typeof body.resposta === 'string' ? body.resposta : ''
    const typeHint = body.type as ConversationType | undefined
    const agentKey = typeof body.agentKey === 'string' ? body.agentKey : undefined
    const agentNome = typeof body.agentNome === 'string' ? body.agentNome : undefined
    const clienteNome = typeof body.clienteNome === 'string' ? body.clienteNome : undefined
    const messages = Array.isArray(body.messages) ? (body.messages as IaMessage[]) : undefined

    // Petição / busca: formato determinístico do produto.
    if (typeHint === 'peticao') {
      return Response.json({
        titulo: tituloPeticao(encurtarTituloAgente(agentKey, agentNome), clienteNome),
        type: 'peticao' as ConversationType,
      })
    }
    if (typeHint === 'busca') {
      return Response.json({
        titulo: tituloBusca(clienteNome || 'cliente'),
        type: 'busca' as ConversationType,
      })
    }

    if (messages?.length) {
      const inf = inferirTituloDaConversa(messages, { agentKey, agentNome, clienteNome })
      if (inf.type === 'peticao' || inf.type === 'busca') {
        return Response.json({ titulo: inf.title, type: inf.type })
      }
      // dúvida → tenta Haiku abaixo; fallback = inf.title
      if (!pergunta.trim()) {
        const user = messages.find((m) => m.role === 'user' && m.content?.trim())
        if (user?.content) {
          // usa pergunta extraída
          body._perguntaExtraida = user.content
        }
      }
    }

    const perguntaFinal = pergunta.trim() || String(body._perguntaExtraida || '')
    if (!perguntaFinal) {
      return Response.json({ error: 'Pergunta obrigatória.' }, { status: 400 })
    }

    try {
      const completion = await anthropic.messages.create(
        {
          model: MODELO_AUX,
          max_tokens: 40,
          system: montarSystemComCache1h({ cacheable: SYSTEM }),
          messages: [{
            role: 'user',
            content:
              `Pergunta do advogado:\n${perguntaFinal.slice(0, 1500)}\n\n` +
              `Resposta da IA:\n${resposta.slice(0, 1500)}\n\nGere o título.`,
          }],
        },
        { headers: headersCacheEstendido() },
      )

      void registrarIaUsage({
        userId: null,
        acao: 'titulo',
        modelo: MODELO_AUX,
        ...usageDeRespostaAnthropic(completion.usage),
      })

      const bruto = completion.content[0]?.type === 'text' ? completion.content[0].text : ''
      const titulo = normalizarTituloDuvida(bruto)
      if (titulo) return Response.json({ titulo, type: 'duvida' as ConversationType })
    } catch {
      /* fallback local */
    }

    const titulo = tituloDuvidaHeuristico(perguntaFinal)
    if (!titulo) {
      return Response.json({ error: 'Não foi possível gerar o título.' }, { status: 502 })
    }
    return Response.json({ titulo, type: 'duvida' as ConversationType })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Erro'
    return Response.json({ error: message }, { status: 500 })
  }
}
