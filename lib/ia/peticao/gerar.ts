/**
 * Pipeline híbrido Prompt L:
 * extração (Haiku) → plano (Sonnet) → redação paralela → travas → montagem.
 */

import Anthropic from '@anthropic-ai/sdk'
import type { SupabaseClient } from '@supabase/supabase-js'
import { itensVigentes } from '@/lib/base-juridica'
import { createAdminClient } from '@/lib/supabase/admin'
import { registrarIaUsage } from '@/lib/ia/usage'
import type { Database } from '@/lib/supabase/database.types'
import { extrairDadosPeticao } from './extracao'
import { gerarPlanoPeticao, planoEstaCompleto } from './plano'
import { redigirSecoesParalelo, refazerSecao } from './redacao'
import { blocosFixosPeticao, montarTextoPeticaoHibrida } from './montagem'
import { mapaPlaceholdersDeForm } from './placeholders'
import { criarLogRefacoes } from './refacoes'
import { aplicarTravas } from './travas'
import type {
  ExtracaoPeticao,
  PlanoPeticao,
  ResultadoPeticaoHibrida,
  SecoesRedacao,
  SecaoProblema,
} from './tipos'

type Client = SupabaseClient<Database>
type UsageAcc = {
  inputTokens: number
  outputTokens: number
  cacheCreationTokens: number
  cacheReadTokens: number
}

function nowMs() {
  return typeof performance !== 'undefined' && performance.now
    ? performance.now()
    : Date.now()
}

function somar(acc: UsageAcc, u: UsageAcc) {
  acc.inputTokens += u.inputTokens
  acc.outputTokens += u.outputTokens
  acc.cacheCreationTokens += u.cacheCreationTokens
  acc.cacheReadTokens += u.cacheReadTokens
}

function emitirFatias(
  text: string,
  onDelta?: (t: string) => void,
  size = 400,
) {
  if (!onDelta || !text) return
  for (let i = 0; i < text.length; i += size) {
    onDelta(text.slice(i, i + size))
  }
}

const MAX_TENTATIVAS_SECAO = 2

export async function gerarPeticaoPipelineHibrido(opts: {
  anthropic: Anthropic
  agentType: string
  formData: Record<string, unknown>
  lawyer: Record<string, unknown>
  clientName: string
  formJson: string
  userId: string
  officeId?: string | null
  resumosAnexos?: string
  onDelta?: (text: string) => void
  onProgress?: (label: string) => void
  client?: Client
}): Promise<ResultadoPeticaoHibrida> {
  const t0 = nowMs()
  let ttftMs: number | null = null
  const usageAcc: UsageAcc = {
    inputTokens: 0,
    outputTokens: 0,
    cacheCreationTokens: 0,
    cacheReadTokens: 0,
  }
  const log = criarLogRefacoes()
  const sb = opts.client ?? createAdminClient()

  opts.onProgress?.('Extraindo dados (Haiku)')
  const { extracao, usage: uExt } = await extrairDadosPeticao({
    anthropic: opts.anthropic,
    formJson: opts.formJson,
    resumosAnexos: opts.resumosAnexos,
  })
  somar(usageAcc, uExt)

  // Mescla extração nos placeholders (sistema preenche; IA não digita)
  const formMesclado: Record<string, unknown> = {
    ...opts.formData,
    ...Object.fromEntries(
      Object.entries(extracao.cliente).filter(
        ([, v]) => v != null && String(v).trim(),
      ),
    ),
  }
  const mapa = mapaPlaceholdersDeForm(formMesclado, opts.clientName)

  let plano: PlanoPeticao = {
    fatos: [],
    teses: [],
    pedidos: [],
    estrutura: [],
    pontosAtencao: [],
  }

  opts.onProgress?.('Montando plano (Sonnet)')
  for (let tentativa = 1; tentativa <= MAX_TENTATIVAS_SECAO + 1; tentativa++) {
    const { plano: p, usage: uPlano } = await gerarPlanoPeticao({
      anthropic: opts.anthropic,
      extracao,
      formJson: opts.formJson,
      agentType: opts.agentType,
      client: sb,
    })
    somar(usageAcc, uPlano)
    plano = p
    const check = planoEstaCompleto(plano)
    if (check.ok) break
    log.registrar('plano', check.motivo || 'Plano incompleto', tentativa)
    if (tentativa > MAX_TENTATIVAS_SECAO) break
  }

  const vigentes = await itensVigentes({ client: sb, limit: 200 })
  const basesPermitidas = vigentes.itens
    .map((i) => `- ${i.identificador}`)
    .join('\n')

  const tituloAcao = String(
    formMesclado.titulo_acao ||
      formMesclado.tipo_acao ||
      formMesclado.beneficio ||
      opts.agentType.replace(/-/g, ' ').toUpperCase(),
  )

  opts.onProgress?.('Redigindo seções em paralelo')
  let { secoes, usage: uRed } = await redigirSecoesParalelo({
    anthropic: opts.anthropic,
    plano,
    extracao,
    tituloAcao,
    basesPermitidas:
      basesPermitidas || '(cadastre itens vigentes na base jurídica)',
  })
  somar(usageAcc, uRed)

  if (ttftMs == null) ttftMs = Math.round(nowMs() - t0)

  // Streaming progressivo das seções
  const fixed = blocosFixosPeticao({
    formData: formMesclado,
    lawyer: opts.lawyer,
    clientName: opts.clientName,
    agentType: opts.agentType,
  })
  emitirFatias(fixed.enderecamento + '\n\n', opts.onDelta)

  let tentativasSecao = 0
  let marcarRevisaoHumana = false
  let avisosCitacao: string[] = []

  for (let ciclo = 0; ciclo <= MAX_TENTATIVAS_SECAO; ciclo++) {
    const travas = await aplicarTravas({
      plano,
      secoes,
      extracao,
      formJson: opts.formJson,
      mapa,
      tentativasEsgotadas: ciclo >= MAX_TENTATIVAS_SECAO,
      client: sb,
    })
    avisosCitacao = travas.avisosCitacao

    if (travas.ok) break

    if (ciclo >= MAX_TENTATIVAS_SECAO) {
      marcarRevisaoHumana = true
      for (const p of travas.problemas) {
        log.registrar(p.secao, `Esgotado: ${p.motivo}`, ciclo)
      }
      break
    }

    // Refaz só a primeira seção com problema (exceto citacoes — só aviso)
    const alvo = travas.problemas.find((p) => p.secao !== 'citacoes')
    if (!alvo) break

    tentativasSecao += 1
    log.registrar(alvo.secao, alvo.motivo, tentativasSecao)

    if (alvo.secao === 'plano') {
      const { plano: p2, usage: u2 } = await gerarPlanoPeticao({
        anthropic: opts.anthropic,
        extracao,
        formJson: opts.formJson,
        agentType: opts.agentType,
        client: sb,
      })
      somar(usageAcc, u2)
      plano = p2
      continue
    }

    const secaoRefazer = mapearSecaoRefazer(alvo.secao)
    const { secoes: s2, usage: u3 } = await refazerSecao({
      anthropic: opts.anthropic,
      secao: secaoRefazer,
      motivo: alvo.motivo,
      plano,
      extracao,
      secoesAtuais: secoes,
      basesPermitidas,
    })
    somar(usageAcc, u3)
    secoes = s2
  }

  opts.onProgress?.('Montando petição')
  emitirFatias(secoes.qualificacao + '\n\n', opts.onDelta)
  emitirFatias('DOS FATOS\n\n' + secoes.fatos + '\n\n', opts.onDelta)
  emitirFatias('DO DIREITO\n\n' + secoes.fundamentacao + '\n\n', opts.onDelta)
  emitirFatias('DOS PEDIDOS\n\n' + secoes.pedidos + '\n\n', opts.onDelta)
  emitirFatias(fixed.fecho_assinatura, opts.onDelta)

  let texto = montarTextoPeticaoHibrida({
    enderecamento: fixed.enderecamento,
    fecho: fixed.fecho_assinatura,
    secoes,
    mapa,
    avisosCitacao,
  })

  if (marcarRevisaoHumana) {
    texto +=
      '\n\n<!-- REVISAO_HUMANA: travas esgotaram após 2 tentativas — revisar antes de protocolar -->\n'
  }

  // Prompt M: revisão Haiku+Sonnet roda após persistir o documento
  // (gerar-documento-server → lib/ia/revisao), em segundo plano e sem cota.

  const totalIaMs = Math.round(nowMs() - t0)

  void registrarIaUsage({
    userId: opts.userId,
    officeId: opts.officeId ?? null,
    acao: 'peticao_hibrida',
    modelo: 'pipeline_hibrido_L',
    ...usageAcc,
    agentType: opts.agentType,
    meta: {
      modo: 'hibrido_prompt_L',
      refacoes: log.listar(),
      marcarRevisaoHumana,
      avisosCitacao,
    },
  })

  return {
    texto,
    plano,
    extracao,
    secoes,
    refacoes: log.listar(),
    marcarRevisaoHumana,
    avisosCitacao,
    timing: {
      ttftMs,
      totalIaMs,
      inputTokens: usageAcc.inputTokens,
      outputTokens: usageAcc.outputTokens,
      cacheCreationTokens: usageAcc.cacheCreationTokens,
      cacheReadTokens: usageAcc.cacheReadTokens,
      continuacoes: tentativasSecao,
    },
  }
}

function mapearSecaoRefazer(
  secao: SecaoProblema,
): 'qualificacao' | 'fatos' | 'fundamentacao' | 'pedidos' | 'tese' {
  if (secao === 'qualificacao') return 'qualificacao'
  if (secao === 'fatos') return 'fatos'
  if (secao === 'pedidos') return 'pedidos'
  if (secao === 'tese') return 'tese'
  return 'fundamentacao'
}

/** Reexport tipo para callers. */
export type { ExtracaoPeticao, PlanoPeticao, SecoesRedacao }
