/**
 * Pipeline da análise previdenciária.
 * - modo 'sonnet' (padrão): parecer único via Sonnet (comportamento legado).
 * - modo 'hibrido': cálculos por código + Haiku descritivo + Sonnet juízo.
 */

import Anthropic from '@anthropic-ai/sdk'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  headersCacheEstendido,
  montarSystemComCache1h,
} from '@/lib/ia/cache'
import { MODELO_PETICAO } from '@/lib/ia/modelos'
import { registrarIaUsage, usageDeRespostaAnthropic } from '@/lib/ia/usage'
import { resolverPeticaoModo } from '@/lib/ia/peticao/modo'
import { createAdminClient } from '@/lib/supabase/admin'
import type { Database } from '@/lib/supabase/database.types'
import { carregarBaseLegalVigente, INSTRUCOES_FIXAS_ANALISE } from './base-legal'
import { calcularAnaliseCaso } from './calculos-caso'
import { redigirDescritivoAnalise } from './descritivo'
import { redigirJuizoAnalise } from './juizo'
import { montarTextoAnaliseHibrida } from './montar'
import type {
  AnaliseModo,
  EntradaAnalise,
  ResultadoAnalise,
  UsageAnalise,
} from './tipos'

type Client = SupabaseClient<Database>

function nowMs() {
  return typeof performance !== 'undefined' && performance.now
    ? performance.now()
    : Date.now()
}

function somarUsage(a: UsageAnalise, b: UsageAnalise): UsageAnalise {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    cacheCreationTokens: a.cacheCreationTokens + b.cacheCreationTokens,
    cacheReadTokens: a.cacheReadTokens + b.cacheReadTokens,
  }
}

const USAGE_ZERO: UsageAnalise = {
  inputTokens: 0,
  outputTokens: 0,
  cacheCreationTokens: 0,
  cacheReadTokens: 0,
}

function emitirFatias(
  text: string,
  onDelta?: (t: string) => void,
  size = 500,
) {
  if (!onDelta || !text) return
  for (let i = 0; i < text.length; i += size) {
    onDelta(text.slice(i, i + size))
  }
}

async function gerarModoSonnet(opts: {
  anthropic: Anthropic
  entrada: EntradaAnalise
  baseLegalTexto: string
  onDelta?: (text: string) => void
}): Promise<{ texto: string; usage: UsageAnalise }> {
  const system = montarSystemComCache1h({
    cacheable: `${INSTRUCOES_FIXAS_ANALISE}\n\n${opts.baseLegalTexto}`,
    dynamic: `Emita um parecer técnico completo com:
1. ANÁLISE DE ELEGIBILIDADE
2. FUNDAMENTO LEGAL (só da base vigente)
3. JURISPRUDÊNCIA RELEVANTE (só se estiver na base)
4. PONTOS FAVORÁVEIS
5. PONTOS DE ATENÇÃO
6. ESTRATÉGIA RECOMENDADA
7. DOCUMENTAÇÃO NECESSÁRIA
8. CONCLUSÃO`,
  })

  const user = `DADOS DO CASO:
- Cliente: ${opts.entrada.clienteNome || 'Não informado'}${opts.entrada.clienteCpf ? ` (CPF: ${opts.entrada.clienteCpf})` : ''}
- Zona: ${opts.entrada.zona === 'rural' ? 'Rural' : opts.entrada.zona === 'urbana' ? 'Urbana' : 'Não informada'}
- Profissão: ${opts.entrada.profissao || 'Não informada'}
- Benefício Requerido: ${opts.entrada.tipoBeneficio}
- Data de Nascimento: ${opts.entrada.dataNascimento || 'Não informado'}
- Data do Requerimento/Indeferimento: ${opts.entrada.dataRequerimento || 'Não informado'}
- Tempo de Contribuição: ${opts.entrada.tempoContribuicaoTexto || 'Não informado'}
- Renda Familiar Mensal: ${opts.entrada.rendaFamiliar != null ? `R$ ${opts.entrada.rendaFamiliar}` : 'Não informado'}
- Situação Atual: ${opts.entrada.situacaoAtual || 'Não informado'}
- Observações: ${opts.entrada.observacoes || 'Nenhuma'}
- Petições anteriores: ${opts.entrada.peticoesAnteriores ?? 0}`

  const stream = opts.anthropic.messages.stream(
    {
      model: MODELO_PETICAO,
      max_tokens: 4500,
      temperature: 0.3,
      system,
      messages: [{ role: 'user', content: user }],
    },
    { headers: headersCacheEstendido() },
  )

  let texto = ''
  stream.on('text', (delta) => {
    texto += delta
    opts.onDelta?.(delta)
  })

  const finalMsg = await stream.finalMessage()
  if (!texto.trim()) {
    texto =
      finalMsg.content
        .filter((b) => b.type === 'text')
        .map((b) => ('text' in b ? b.text : ''))
        .join('')
        .trim()
    if (texto) emitirFatias(texto, opts.onDelta)
  }

  return { texto, usage: usageDeRespostaAnthropic(finalMsg.usage) }
}

async function gerarModoHibrido(opts: {
  anthropic: Anthropic
  entrada: EntradaAnalise
  baseLegalTexto: string
  client?: Client
  onDelta?: (text: string) => void
  onProgress?: (label: string) => void
}): Promise<{
  texto: string
  usage: UsageAnalise
  calculos: Awaited<ReturnType<typeof calcularAnaliseCaso>>
  partes: {
    calculos: string
    descritivo: string
    juizo: string
  }
}> {
  opts.onProgress?.('Calculando por código')
  const calculos = await calcularAnaliseCaso(opts.entrada, { client: opts.client })

  opts.onProgress?.('Redigindo descritivo (Haiku) e juízo (Sonnet)')
  const [desc, juizo] = await Promise.all([
    redigirDescritivoAnalise({
      anthropic: opts.anthropic,
      entrada: opts.entrada,
      calculos,
      baseLegalTexto: opts.baseLegalTexto,
    }),
    redigirJuizoAnalise({
      anthropic: opts.anthropic,
      entrada: opts.entrada,
      calculos,
      baseLegalTexto: opts.baseLegalTexto,
    }),
  ])

  const partes = {
    calculos: calculos.numerosTexto,
    descritivo: desc.texto,
    juizo: juizo.texto,
  }
  const texto = montarTextoAnaliseHibrida(partes)
  emitirFatias(texto, opts.onDelta)

  return {
    texto,
    usage: somarUsage(desc.usage, juizo.usage),
    calculos,
    partes,
  }
}

export async function gerarAnalisePrevidenciaria(opts: {
  anthropic: Anthropic
  entrada: EntradaAnalise
  userId: string
  officeId?: string | null
  /** Força modo; senão lê offices.peticao_modo (mesma flag do híbrido). */
  forcarModo?: AnaliseModo | null
  onDelta?: (text: string) => void
  onProgress?: (label: string) => void
  client?: Client
}): Promise<ResultadoAnalise> {
  const t0 = nowMs()
  const sb = opts.client ?? createAdminClient()
  const modo: AnaliseModo =
    opts.forcarModo || (await resolverPeticaoModo(opts.officeId))

  opts.onProgress?.('Carregando base jurídica vigente')
  const { texto: baseLegalTexto, error: errBase } = await carregarBaseLegalVigente({
    client: sb,
  })
  if (errBase) {
    console.warn('[analise] base jurídica:', errBase)
  }

  let texto = ''
  let usage: UsageAnalise = USAGE_ZERO
  let calculos: ResultadoAnalise['calculos'] = null
  let partes: ResultadoAnalise['partes'] = null
  let modelo = MODELO_PETICAO

  if (modo === 'hibrido') {
    const h = await gerarModoHibrido({
      anthropic: opts.anthropic,
      entrada: opts.entrada,
      baseLegalTexto,
      client: sb,
      onDelta: opts.onDelta,
      onProgress: opts.onProgress,
    })
    texto = h.texto
    usage = h.usage
    calculos = h.calculos
    partes = h.partes
    modelo = 'pipeline_analise_hibrida_P'
  } else {
    opts.onProgress?.('Gerando parecer (Sonnet)')
    const s = await gerarModoSonnet({
      anthropic: opts.anthropic,
      entrada: opts.entrada,
      baseLegalTexto,
      onDelta: opts.onDelta,
    })
    texto = s.texto
    usage = s.usage
  }

  const totalIaMs = Math.round(nowMs() - t0)

  void registrarIaUsage({
    userId: opts.userId,
    officeId: opts.officeId,
    acao: 'analise_previdenciaria',
    modelo,
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    cacheCreationTokens: usage.cacheCreationTokens,
    cacheReadTokens: usage.cacheReadTokens,
    meta: {
      modo,
      tipoBeneficio: opts.entrada.tipoBeneficio,
      totalIaMs,
    },
  })

  return {
    texto,
    modo,
    calculos,
    partes,
    usage,
    modelo,
    totalIaMs,
  }
}
