/**
 * Haiku só como apoio para trechos que o parser determinístico não resolveu.
 */

import Anthropic from '@anthropic-ai/sdk'
import { MODELO_AUX } from '@/lib/ia/modelos'
import { montarSystemComCache1h, headersCacheEstendido } from '@/lib/ia/cache'
import { registrarIaUsage, usageDeRespostaAnthropic } from '@/lib/ia/usage'
import type {
  CnisIndicadorExtraido,
  CnisRemuneracaoExtraida,
  CnisVinculoExtraido,
} from './tipos'
import { INDICADORES_CNIS_CONHECIDOS } from './tipos'

const SYSTEM = `Você extrai dados de trechos de CNIS (Cadastro Nacional de Informações Sociais) brasileiro.
NÃO invente. Use null/[] quando não houver. Responda APENAS JSON válido:
{
  "vinculos": [{"empregador":"","inicio":"YYYY-MM-DD|null","fim":"YYYY-MM-DD|null","tipo_filiado":null,"indicadores":[]}],
  "remuneracoes": [{"competencia":"YYYY-MM","valor":1234.56,"indicadores":[]}],
  "indicadores": [{"codigo":"PEXT","descricao":null,"competencia":null,"empregador":null,"contexto":null}]
}
Datas em ISO. Valores numéricos com ponto decimal. Códigos de indicador em maiúsculas (PEXT, PREC-MENOR-MIN, AVRC…).`

type HaikuPayload = {
  vinculos?: CnisVinculoExtraido[]
  remuneracoes?: CnisRemuneracaoExtraida[]
  indicadores?: CnisIndicadorExtraido[]
}

function parseJson(raw: string): HaikuPayload | null {
  const limpo = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '')
  try {
    return JSON.parse(limpo) as HaikuPayload
  } catch {
    const m = limpo.match(/\{[\s\S]*\}/)
    if (!m) return null
    try {
      return JSON.parse(m[0]) as HaikuPayload
    } catch {
      return null
    }
  }
}

function textoDeResposta(msg: Anthropic.Message): string {
  return msg.content
    .filter((b) => b.type === 'text')
    .map((b) => ('text' in b ? b.text : ''))
    .join('')
    .trim()
}

function normalizarVinculo(v: unknown): CnisVinculoExtraido | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const empregador = String(o.empregador || '').trim()
  if (!empregador) return null
  return {
    empregador,
    inicio: o.inicio ? String(o.inicio).slice(0, 10) : null,
    fim: o.fim ? String(o.fim).slice(0, 10) : null,
    tipo_filiado: o.tipo_filiado != null ? String(o.tipo_filiado) : null,
    indicadores: Array.isArray(o.indicadores)
      ? o.indicadores.map((x) => String(x).toUpperCase())
      : undefined,
    fonte: 'haiku',
  }
}

function normalizarRem(r: unknown): CnisRemuneracaoExtraida | null {
  if (!r || typeof r !== 'object') return null
  const o = r as Record<string, unknown>
  const competencia = String(o.competencia || '').trim()
  if (!/^\d{4}-\d{2}$/.test(competencia)) return null
  const valor =
    typeof o.valor === 'number'
      ? o.valor
      : o.valor != null
        ? Number(String(o.valor).replace(',', '.'))
        : null
  return {
    competencia,
    valor: valor != null && Number.isFinite(valor) ? valor : null,
    indicadores: Array.isArray(o.indicadores)
      ? o.indicadores.map((x) => String(x).toUpperCase())
      : undefined,
    fonte: 'haiku',
  }
}

function normalizarInd(i: unknown): CnisIndicadorExtraido | null {
  if (!i || typeof i !== 'object') return null
  const o = i as Record<string, unknown>
  const codigo = String(o.codigo || '').trim().toUpperCase()
  if (!codigo) return null
  return {
    codigo,
    descricao:
      o.descricao != null
        ? String(o.descricao)
        : INDICADORES_CNIS_CONHECIDOS[codigo] || null,
    competencia: o.competencia != null ? String(o.competencia) : null,
    empregador: o.empregador != null ? String(o.empregador) : null,
    contexto: o.contexto != null ? String(o.contexto).slice(0, 200) : null,
    fonte: 'haiku',
  }
}

/** Chama Haiku em 1–N trechos e mescla no resultado parcial. */
export async function complementarComHaiku(opts: {
  trechos: string[]
  userId?: string | null
  officeId?: string | null
  anthropic?: Anthropic
}): Promise<{
  vinculos: CnisVinculoExtraido[]
  remuneracoes: CnisRemuneracaoExtraida[]
  indicadores: CnisIndicadorExtraido[]
  usado: boolean
}> {
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey || !opts.trechos.length) {
    return { vinculos: [], remuneracoes: [], indicadores: [], usado: false }
  }

  const anthropic =
    opts.anthropic || new Anthropic({ apiKey })
  const system = montarSystemComCache1h({ cacheable: SYSTEM })

  const vinculos: CnisVinculoExtraido[] = []
  const remuneracoes: CnisRemuneracaoExtraida[] = []
  const indicadores: CnisIndicadorExtraido[] = []

  for (const trecho of opts.trechos.slice(0, 3)) {
    try {
      const res = await anthropic.messages.create(
        {
          model: MODELO_AUX,
          max_tokens: 2000,
          system,
          messages: [
            {
              role: 'user',
              content: `TRECHO CNIS:\n${trecho}`,
            },
          ],
        },
        { headers: headersCacheEstendido() },
      )
      void registrarIaUsage({
        userId: opts.userId ?? null,
        officeId: opts.officeId,
        acao: 'anexo',
        modelo: MODELO_AUX,
        ...usageDeRespostaAnthropic(res.usage),
        meta: { etapa: 'cnis_haiku_apoio' },
      })
      const parsed = parseJson(textoDeResposta(res))
      if (!parsed) continue
      for (const v of parsed.vinculos || []) {
        const n = normalizarVinculo(v)
        if (n) vinculos.push(n)
      }
      for (const r of parsed.remuneracoes || []) {
        const n = normalizarRem(r)
        if (n) remuneracoes.push(n)
      }
      for (const i of parsed.indicadores || []) {
        const n = normalizarInd(i)
        if (n) indicadores.push(n)
      }
    } catch (e) {
      console.warn('[cnis/haiku-apoio]', e instanceof Error ? e.message : e)
    }
  }

  return {
    vinculos,
    remuneracoes,
    indicadores,
    usado: vinculos.length + remuneracoes.length + indicadores.length > 0,
  }
}
