/**
 * Plano (Sonnet): fatos F1..Fn, teses T1..Tn (base legal só da base jurídica),
 * pedidos P1..Pn, estrutura e pontos de atenção.
 */

import Anthropic from '@anthropic-ai/sdk'
import { MODELO_PETICAO } from '@/lib/ia/modelos'
import { headersCacheEstendido, montarSystemComCache1h } from '@/lib/ia/cache'
import { usageDeRespostaAnthropic } from '@/lib/ia/usage'
import { itensVigentes } from '@/lib/base-juridica'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { blocoExemplosPrompt } from './exemplos'
import type { ExtracaoPeticao, PlanoPeticao } from './tipos'

type Client = SupabaseClient<Database>

const TOOL_NAME = 'registrar_plano_peticao'

const TOOL_PLANO: Anthropic.Tool = {
  name: TOOL_NAME,
  description:
    'Registra o plano estruturado da petição previdenciária (fatos, teses, pedidos).',
  input_schema: {
    type: 'object',
    required: ['fatos', 'teses', 'pedidos', 'estrutura', 'pontosAtencao'],
    properties: {
      fatos: {
        type: 'array',
        items: {
          type: 'object',
          required: ['id', 'texto', 'fonte'],
          properties: {
            id: { type: 'string', description: 'F1, F2, ...' },
            texto: { type: 'string' },
            fonte: {
              type: 'string',
              description: 'De onde veio nos dados/anexos',
            },
          },
        },
      },
      teses: {
        type: 'array',
        items: {
          type: 'object',
          required: ['id', 'enunciado', 'fatos', 'baseLegal'],
          properties: {
            id: { type: 'string', description: 'T1, T2, ...' },
            enunciado: { type: 'string' },
            fatos: {
              type: 'array',
              items: { type: 'string' },
              description: 'IDs F1..Fn',
            },
            baseLegal: {
              type: 'string',
              description: 'Citação EXATA da base jurídica vigente',
            },
            jurisprudencia: { type: 'string' },
          },
        },
      },
      pedidos: {
        type: 'array',
        items: {
          type: 'object',
          required: ['id', 'texto', 'teseId'],
          properties: {
            id: { type: 'string', description: 'P1, P2, ...' },
            texto: { type: 'string' },
            teseId: { type: 'string', description: 'T1..Tn' },
          },
        },
      },
      estrutura: {
        type: 'array',
        items: { type: 'string' },
      },
      pontosAtencao: {
        type: 'array',
        items: { type: 'string' },
      },
    },
  },
}

function catalogoBaseParaPrompt(itens: { identificador: string; ementa: string | null }[]): string {
  if (!itens.length) {
    return '(Base jurídica vigente vazia no momento — não invente citações; use apenas o que for listado.)'
  }
  return itens
    .slice(0, 120)
    .map((i) => `- ${i.identificador}${i.ementa ? `: ${i.ementa.slice(0, 160)}` : ''}`)
    .join('\n')
}

function planoVazio(): PlanoPeticao {
  return {
    fatos: [],
    teses: [],
    pedidos: [],
    estrutura: [],
    pontosAtencao: [],
  }
}

function parsePlanoInput(input: unknown): PlanoPeticao {
  if (!input || typeof input !== 'object') return planoVazio()
  const o = input as Record<string, unknown>
  const fatos = Array.isArray(o.fatos) ? o.fatos : []
  const teses = Array.isArray(o.teses) ? o.teses : []
  const pedidos = Array.isArray(o.pedidos) ? o.pedidos : []
  return {
    fatos: fatos.map((f, i) => {
      const x = f as Record<string, unknown>
      return {
        id: String(x.id || `F${i + 1}`),
        texto: String(x.texto || '').trim(),
        fonte: String(x.fonte || '').trim(),
      }
    }),
    teses: teses.map((t, i) => {
      const x = t as Record<string, unknown>
      return {
        id: String(x.id || `T${i + 1}`),
        enunciado: String(x.enunciado || '').trim(),
        fatos: Array.isArray(x.fatos)
          ? x.fatos.map((id) => String(id))
          : [],
        baseLegal: String(x.baseLegal || '').trim(),
        jurisprudencia:
          x.jurisprudencia != null ? String(x.jurisprudencia) : null,
      }
    }),
    pedidos: pedidos.map((p, i) => {
      const x = p as Record<string, unknown>
      return {
        id: String(x.id || `P${i + 1}`),
        texto: String(x.texto || '').trim(),
        teseId: String(x.teseId || '').trim(),
      }
    }),
    estrutura: Array.isArray(o.estrutura)
      ? o.estrutura.map((s) => String(s))
      : [],
    pontosAtencao: Array.isArray(o.pontosAtencao)
      ? o.pontosAtencao.map((s) => String(s))
      : [],
  }
}

export function planoEstaCompleto(plano: PlanoPeticao): {
  ok: boolean
  motivo: string | null
} {
  if (!plano.fatos.length) return { ok: false, motivo: 'Plano sem fatos F1..Fn' }
  if (!plano.teses.length) return { ok: false, motivo: 'Plano sem teses T1..Tn' }
  if (!plano.pedidos.length) return { ok: false, motivo: 'Plano sem pedidos P1..Pn' }
  if (!plano.estrutura.length) {
    return { ok: false, motivo: 'Plano sem estrutura' }
  }
  for (const t of plano.teses) {
    if (!t.baseLegal.trim()) {
      return { ok: false, motivo: `Tese ${t.id} sem base legal` }
    }
    if (!t.fatos.length) {
      return { ok: false, motivo: `Tese ${t.id} sem fatos vinculados` }
    }
  }
  for (const p of plano.pedidos) {
    if (!p.teseId.trim()) {
      return { ok: false, motivo: `Pedido ${p.id} sem tese` }
    }
  }
  return { ok: true, motivo: null }
}

export async function gerarPlanoPeticao(opts: {
  anthropic: Anthropic
  extracao: ExtracaoPeticao
  formJson: string
  agentType: string
  client?: Client
}): Promise<{
  plano: PlanoPeticao
  usage: ReturnType<typeof usageDeRespostaAnthropic>
}> {
  const vigentes = await itensVigentes({
    client: opts.client,
    limit: 200,
  })
  const catalogo = catalogoBaseParaPrompt(vigentes.itens)

  const system = montarSystemComCache1h({
    cacheable: `Você é advogado previdenciarista. Monte o PLANO da petição (não redija a peça).
Use a tool ${TOOL_NAME}.
Regras:
- Fatos F1..Fn: só o que está nos dados/anexos; cada fato com fonte.
- Teses T1..Tn: cada uma com baseLegal SOMENTE da lista da base jurídica vigente abaixo.
- Pedidos P1..Pn: cada pedido ligado a uma tese (teseId).
- Não digite CPF/nome/endereço reais — use {{nome}}, {{cpf}}, {{nb}}, {{endereco}}, {{der}}, {{dib}}.
- Temperatura baixa; não invente jurisprudência fora da base.

BASE JURÍDICA VIGENTE (única fonte de citações):
${catalogo}

${blocoExemplosPrompt()}`,
    dynamic: `Agente: ${opts.agentType}`,
  })

  const user = `EXTRAÇÃO JSON:\n${JSON.stringify(opts.extracao, null, 2)}\n\nFORMULÁRIO:\n${opts.formJson}\n\nChame a tool ${TOOL_NAME} com o plano completo.`

  const result = await opts.anthropic.messages.create(
    {
      model: MODELO_PETICAO,
      max_tokens: 3500,
      temperature: 0.2,
      system,
      tools: [TOOL_PLANO],
      tool_choice: { type: 'tool', name: TOOL_NAME },
      messages: [{ role: 'user', content: user }],
    },
    { headers: headersCacheEstendido() },
  )

  let plano = planoVazio()
  for (const block of result.content) {
    if (block.type === 'tool_use' && block.name === TOOL_NAME) {
      plano = parsePlanoInput(block.input)
      break
    }
  }

  // Fallback: às vezes o modelo devolve JSON em texto
  if (!plano.fatos.length) {
    const texto = result.content
      .filter((b) => b.type === 'text')
      .map((b) => ('text' in b ? b.text : ''))
      .join('')
    try {
      const limpo = texto
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim()
      plano = parsePlanoInput(JSON.parse(limpo))
    } catch {
      // mantém vazio — travas pedirão refação
    }
  }

  return {
    plano,
    usage: usageDeRespostaAnthropic(result.usage),
  }
}
