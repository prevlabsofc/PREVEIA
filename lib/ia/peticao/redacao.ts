/**
 * Redação em paralelo:
 * - Sonnet: fundamentação
 * - Haiku: qualificação, fatos (do JSON), pedidos (do plano)
 */

import Anthropic from '@anthropic-ai/sdk'
import { MODELO_AUX, MODELO_PETICAO } from '@/lib/ia/modelos'
import { headersCacheEstendido } from '@/lib/ia/cache'
import { usageDeRespostaAnthropic } from '@/lib/ia/usage'
import { blocoExemplosPrompt } from './exemplos'
import type { ExtracaoPeticao, PlanoPeticao, SecoesRedacao } from './tipos'

type Usage = ReturnType<typeof usageDeRespostaAnthropic>

function somarUsage(a: Usage, b: Usage): Usage {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    cacheCreationTokens: a.cacheCreationTokens + b.cacheCreationTokens,
    cacheReadTokens: a.cacheReadTokens + b.cacheReadTokens,
  }
}

async function chamarTexto(opts: {
  anthropic: Anthropic
  model: string
  temperature: number
  maxTokens: number
  system: string
  user: string
}): Promise<{ text: string; usage: Usage }> {
  const result = await opts.anthropic.messages.create(
    {
      model: opts.model,
      max_tokens: opts.maxTokens,
      temperature: opts.temperature,
      system: opts.system,
      messages: [{ role: 'user', content: opts.user }],
    },
    { headers: headersCacheEstendido() },
  )
  const text =
    result.content
      .filter((b) => b.type === 'text')
      .map((b) => ('text' in b ? b.text : ''))
      .join('')
      .trim() || ''
  return { text, usage: usageDeRespostaAnthropic(result.usage) }
}

const REGRAS_PLACEHOLDERS = `NUNCA digite nome, CPF, NB, endereço, DER, DIB ou valores reais.
Use exatamente: {{nome}}, {{cpf}}, {{nb}}, {{endereco}}, {{der}}, {{dib}}, {{valor_causa}}, {{rg}}, {{data_nascimento}}, {{estado_civil}}, {{profissao}}, {{nacionalidade}}.
Temperatura baixa. Sem markdown.`

export async function redigirQualificacaoFatosPedidos(opts: {
  anthropic: Anthropic
  plano: PlanoPeticao
  extracao: ExtracaoPeticao
  tituloAcao: string
}): Promise<{
  qualificacao: string
  fatos: string
  pedidos: string
  usage: Usage
}> {
  const system = `Você redige QUALIFICAÇÃO, FATOS e PEDIDOS de petição previdenciária brasileira.
${REGRAS_PLACEHOLDERS}
Responda JSON:
{ "qualificacao": "...", "fatos": "...", "pedidos": "..." }
- qualificacao: parágrafo de qualificação da parte autora (placeholders) + título da ação + em face do INSS.
- fatos: narrativa a partir dos fatos do plano (F1..Fn) e da extração; sem inventar.
- pedidos: alíneas a partir de P1..Pn do plano.
${blocoExemplosPrompt()}`

  const user = `TÍTULO DA AÇÃO: ${opts.tituloAcao}
PLANO:\n${JSON.stringify(opts.plano, null, 2)}
EXTRAÇÃO:\n${JSON.stringify(opts.extracao, null, 2)}`

  const { text, usage } = await chamarTexto({
    anthropic: opts.anthropic,
    model: MODELO_AUX,
    temperature: 0.15,
    maxTokens: 3500,
    system,
    user,
  })

  try {
    const limpo = text
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim()
    const obj = JSON.parse(limpo) as Partial<SecoesRedacao>
    return {
      qualificacao: String(obj.qualificacao || '').trim(),
      fatos: String(obj.fatos || '').trim(),
      pedidos: String(obj.pedidos || '').trim(),
      usage,
    }
  } catch {
    return {
      qualificacao: text.slice(0, 1500),
      fatos: '',
      pedidos: '',
      usage,
    }
  }
}

export async function redigirFundamentacao(opts: {
  anthropic: Anthropic
  plano: PlanoPeticao
  extracao: ExtracaoPeticao
  basesPermitidas: string
}): Promise<{ fundamentacao: string; usage: Usage }> {
  const system = `Você redige a FUNDAMENTAÇÃO JURÍDICA (DO DIREITO) de petição previdenciária.
${REGRAS_PLACEHOLDERS}
- Desenvolva cada tese T1..Tn do plano.
- Cite APENAS dispositivos da lista abaixo (base jurídica vigente).
- Ligue cada argumento aos fatos F1..Fn indicados na tese.
- Inclua jurisprudência só se estiver no plano e na base.

BASE PERMITIDA:
${opts.basesPermitidas}

${blocoExemplosPrompt()}

Responda só com o texto da fundamentação (sem JSON, sem markdown).`

  const user = `PLANO:\n${JSON.stringify(opts.plano, null, 2)}\n\nFATOS EXTRAÍDOS:\n${JSON.stringify(opts.extracao.fatosBrutos)}`

  const { text, usage } = await chamarTexto({
    anthropic: opts.anthropic,
    model: MODELO_PETICAO,
    temperature: 0.2,
    maxTokens: 4500,
    system,
    user,
  })

  return { fundamentacao: text, usage }
}

export async function redigirSecoesParalelo(opts: {
  anthropic: Anthropic
  plano: PlanoPeticao
  extracao: ExtracaoPeticao
  tituloAcao: string
  basesPermitidas: string
}): Promise<{ secoes: SecoesRedacao; usage: Usage }> {
  const [haiku, sonnet] = await Promise.all([
    redigirQualificacaoFatosPedidos({
      anthropic: opts.anthropic,
      plano: opts.plano,
      extracao: opts.extracao,
      tituloAcao: opts.tituloAcao,
    }),
    redigirFundamentacao({
      anthropic: opts.anthropic,
      plano: opts.plano,
      extracao: opts.extracao,
      basesPermitidas: opts.basesPermitidas,
    }),
  ])

  return {
    secoes: {
      qualificacao: haiku.qualificacao,
      fatos: haiku.fatos,
      fundamentacao: sonnet.fundamentacao,
      pedidos: haiku.pedidos,
    },
    usage: somarUsage(haiku.usage, sonnet.usage),
  }
}

/** Refaz só uma seção com problema. */
export async function refazerSecao(opts: {
  anthropic: Anthropic
  secao: 'qualificacao' | 'fatos' | 'fundamentacao' | 'pedidos' | 'tese'
  motivo: string
  plano: PlanoPeticao
  extracao: ExtracaoPeticao
  secoesAtuais: SecoesRedacao
  basesPermitidas: string
  teseId?: string
}): Promise<{ secoes: SecoesRedacao; usage: Usage }> {
  const secoes = { ...opts.secoesAtuais }

  if (opts.secao === 'fundamentacao' || opts.secao === 'tese') {
    const extra =
      opts.secao === 'tese' && opts.teseId
        ? `Refaça especialmente a tese ${opts.teseId}. Motivo: ${opts.motivo}`
        : `Motivo da refação: ${opts.motivo}`
    const { fundamentacao, usage } = await redigirFundamentacao({
      anthropic: opts.anthropic,
      plano: opts.plano,
      extracao: opts.extracao,
      basesPermitidas: `${opts.basesPermitidas}\n\n${extra}`,
    })
    secoes.fundamentacao = fundamentacao
    return { secoes, usage }
  }

  const { qualificacao, fatos, pedidos, usage } =
    await redigirQualificacaoFatosPedidos({
      anthropic: opts.anthropic,
      plano: opts.plano,
      extracao: opts.extracao,
      tituloAcao: 'AÇÃO PREVIDENCIÁRIA',
    })

  if (opts.secao === 'qualificacao') secoes.qualificacao = qualificacao
  else if (opts.secao === 'fatos') secoes.fatos = fatos
  else if (opts.secao === 'pedidos') secoes.pedidos = pedidos

  return { secoes, usage }
}
