/**
 * Classificação em 2 etapas:
 * 1) Haiku — filtra relevância previdenciário/assistencial
 * 2) Sonnet — só nos relevantes (resumo, mudança, vigência, nível, link+trecho)
 * A IA NUNCA inventa norma: exige fonte_url + trecho.
 */

import Anthropic from '@anthropic-ai/sdk'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { MODELO_AUX, MODELO_PETICAO } from '@/lib/ia/modelos'
import { registrarGastoMonitor, limiteDiarioAtingido } from './gasto'
import type { ClassificacaoHaiku, ClassificacaoSonnet, NivelMonitor } from './tipos'

type Client = SupabaseClient<Database>

function extrairJson(texto: string): unknown {
  const t = texto.trim()
  const fence = /```(?:json)?\s*([\s\S]*?)```/.exec(t)
  const raw = fence ? fence[1].trim() : t
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    return JSON.parse(raw.slice(start, end + 1))
  } catch {
    return null
  }
}

function nivelValido(n: unknown): NivelMonitor {
  const s = String(n || '')
  if (s === 'urgente' || s === 'importante' || s === 'informativo') return s
  return 'informativo'
}

export async function filtrarRelevanciaHaiku(
  client: Client,
  opts: {
    tituloFonte: string
    categoria: string
    trecho: string
    simulacao?: boolean
  },
): Promise<{
  result: ClassificacaoHaiku
  limiteAtingido: boolean
  erro?: string
}> {
  const lim = await limiteDiarioAtingido(client)
  if (lim.atingido) {
    return {
      result: { relevante: false, motivo: 'limite diário' },
      limiteAtingido: true,
    }
  }

  if (opts.simulacao) {
    return {
      result: {
        relevante: /previd|inss|benefício|aposent|auxílio|bpc|rgps|rpv/i.test(
          opts.trecho,
        ),
        motivo: 'simulação heurística',
      },
      limiteAtingido: false,
    }
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    return {
      result: { relevante: false, motivo: 'ANTHROPIC_API_KEY ausente' },
      limiteAtingido: false,
      erro: 'ANTHROPIC_API_KEY ausente',
    }
  }

  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  const prompt = `Você filtra textos para um escritório previdenciário brasileiro.
Responda SOMENTE JSON: {"relevante":true|false,"motivo":"..."}.
Relevante = previdenciário, assistencial (BPC/LOAS), INSS, RGPS, contribuições, benefícios, portarias/INs do INSS/MPS, temas STJ/STF/TNU previdenciários, valores (SM, teto, RPV, INPC, IPCA).
Descarte o resto (tributário genérico, penal, etc.).

Fonte: ${opts.tituloFonte}
Categoria: ${opts.categoria}
Trecho:
"""
${opts.trecho.slice(0, 6000)}
"""`

  try {
    const msg = await anthropic.messages.create({
      model: MODELO_AUX,
      max_tokens: 200,
      messages: [{ role: 'user', content: prompt }],
    })
    await registrarGastoMonitor(client, {
      modelo: MODELO_AUX,
      usage: msg.usage,
      meta: { etapa: 'haiku_filtro' },
    })
    const texto = msg.content
      .filter((b) => b.type === 'text')
      .map((b) => b.text)
      .join('\n')
    const parsed = extrairJson(texto) as { relevante?: boolean; motivo?: string } | null
    return {
      result: {
        relevante: Boolean(parsed?.relevante),
        motivo: parsed?.motivo,
      },
      limiteAtingido: false,
    }
  } catch (e) {
    return {
      result: { relevante: false },
      limiteAtingido: false,
      erro: e instanceof Error ? e.message : 'erro haiku',
    }
  }
}

export async function classificarSonnet(
  client: Client,
  opts: {
    tituloFonte: string
    categoria: string
    urlFonte: string
    trecho: string
    simulacao?: boolean
  },
): Promise<{
  result: ClassificacaoSonnet | null
  limiteAtingido: boolean
  erro?: string
}> {
  const lim = await limiteDiarioAtingido(client)
  if (lim.atingido) {
    return { result: null, limiteAtingido: true }
  }

  if (opts.simulacao) {
    return {
      result: {
        titulo: `[SIMULAÇÃO] Mudança em ${opts.tituloFonte}`,
        resumo:
          'Item fictício de simulação.\nNão altera dados reais.\nApenas testa o pipeline.',
        o_que_mudou: 'Conteúdo de teste do monitor.',
        vigencia_inicio: new Date().toISOString().slice(0, 10),
        normas_afetadas: [],
        nivel: 'informativo',
        fonte_url: opts.urlFonte,
        trecho: opts.trecho.slice(0, 500) || 'Trecho de simulação da fonte oficial.',
      },
      limiteAtingido: false,
    }
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    return { result: null, limiteAtingido: false, erro: 'ANTHROPIC_API_KEY ausente' }
  }

  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  const prompt = `Você analisa mudanças em fontes oficiais para previdência brasileira.
NUNCA invente norma, valor ou tese. Só use o que estiver no trecho.
OBRIGATÓRIO: fonte_url (oficial) e trecho (citação literal de onde saiu).
Responda SOMENTE JSON:
{
  "titulo": "...",
  "resumo": "3 linhas",
  "o_que_mudou": "...",
  "vigencia_inicio": "YYYY-MM-DD"|null,
  "normas_afetadas": ["..."],
  "nivel": "urgente"|"importante"|"informativo",
  "fonte_url": "...",
  "trecho": "...",
  "valor_chave": "salario_minimo"|"teto_rgps"|"limite_rpv"|"inpc_mes"|"ipca_mes"|null,
  "valor_numero": number|null
}

URL da fonte: ${opts.urlFonte}
Nome: ${opts.tituloFonte}
Categoria: ${opts.categoria}
Conteúdo:
"""
${opts.trecho.slice(0, 12000)}
"""`

  try {
    const msg = await anthropic.messages.create({
      model: MODELO_PETICAO,
      max_tokens: 1200,
      messages: [{ role: 'user', content: prompt }],
    })
    await registrarGastoMonitor(client, {
      modelo: MODELO_PETICAO,
      usage: msg.usage,
      meta: { etapa: 'sonnet_classificar' },
    })
    const texto = msg.content
      .filter((b) => b.type === 'text')
      .map((b) => b.text)
      .join('\n')
    const parsed = extrairJson(texto) as Record<string, unknown> | null
    if (!parsed) {
      return { result: null, limiteAtingido: false, erro: 'JSON inválido do Sonnet' }
    }

    const fonte_url = String(parsed.fonte_url || opts.urlFonte).trim()
    const trecho = String(parsed.trecho || '').trim()
    if (!fonte_url || !trecho) {
      return {
        result: null,
        limiteAtingido: false,
        erro: 'IA sem fonte_url ou trecho — descartado',
      }
    }

    const valorNum =
      parsed.valor_numero != null && Number.isFinite(Number(parsed.valor_numero))
        ? Number(parsed.valor_numero)
        : null

    return {
      result: {
        titulo: String(parsed.titulo || opts.tituloFonte).slice(0, 300),
        resumo: String(parsed.resumo || '').slice(0, 2000),
        o_que_mudou: String(parsed.o_que_mudou || '').slice(0, 2000),
        vigencia_inicio:
          parsed.vigencia_inicio != null
            ? String(parsed.vigencia_inicio).slice(0, 10)
            : null,
        normas_afetadas: Array.isArray(parsed.normas_afetadas)
          ? parsed.normas_afetadas.map((x) => String(x)).slice(0, 20)
          : [],
        nivel: nivelValido(parsed.nivel),
        fonte_url,
        trecho: trecho.slice(0, 4000),
        valor_chave: parsed.valor_chave != null ? String(parsed.valor_chave) : null,
        valor_numero: valorNum,
      },
      limiteAtingido: false,
    }
  } catch (e) {
    return {
      result: null,
      limiteAtingido: false,
      erro: e instanceof Error ? e.message : 'erro sonnet',
    }
  }
}
