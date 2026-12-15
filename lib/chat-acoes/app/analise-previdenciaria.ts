import 'server-only'

/**
 * Análise previdenciária pelo chat — reaproveita gerarAnalisePrevidenciaria.
 */

import Anthropic from '@anthropic-ai/sdk'
import type { ChatAcoesSupabase } from '@/lib/chat-acoes/tipos'
import { gerarAnalisePrevidenciaria } from '@/lib/ia/analise'
import type { EntradaAnalise } from '@/lib/ia/analise'
import type { VinculoCnis } from '@/lib/calculos-previdenciarios'
import { cnisParaVinculosCalculo } from '@/lib/cnis'
import type { CnisVinculoExtraido } from '@/lib/cnis'
import { checarEConsumirCota } from '@/lib/planos/cota'

export type InputAnalisePrevidenciariaChat = {
  tipo_beneficio: string
  data_nascimento?: string | null
  data_requerimento?: string | null
  tempo_contribuicao?: string | null
  renda_familiar?: number | null
  situacao_atual?: string | null
  observacoes?: string | null
  cliente_id?: string | null
  cliente_nome?: string | null
  cliente_cpf?: string | null
  zona?: 'rural' | 'urbana' | null
  profissao?: string | null
  sexo?: 'M' | 'F' | null
  vinculos?: VinculoCnis[] | null
  /** Vínculos já no formato CNIS extraído (serão convertidos). */
  vinculos_cnis?: CnisVinculoExtraido[] | null
}

function montarEntrada(input: InputAnalisePrevidenciariaChat): EntradaAnalise | null {
  const tipoBeneficio = String(input.tipo_beneficio || '').trim()
  if (!tipoBeneficio) return null

  let vinculos = input.vinculos || null
  if ((!vinculos || !vinculos.length) && input.vinculos_cnis?.length) {
    vinculos = cnisParaVinculosCalculo(input.vinculos_cnis)
  }

  return {
    tipoBeneficio,
    dataNascimento: input.data_nascimento ? String(input.data_nascimento) : null,
    dataRequerimento: input.data_requerimento
      ? String(input.data_requerimento)
      : null,
    tempoContribuicaoTexto: input.tempo_contribuicao
      ? String(input.tempo_contribuicao)
      : null,
    rendaFamiliar:
      input.renda_familiar != null && Number.isFinite(input.renda_familiar)
        ? Number(input.renda_familiar)
        : null,
    situacaoAtual: input.situacao_atual ? String(input.situacao_atual) : null,
    observacoes: input.observacoes ? String(input.observacoes) : null,
    clienteNome: input.cliente_nome ? String(input.cliente_nome) : null,
    clienteCpf: input.cliente_cpf ? String(input.cliente_cpf) : null,
    zona: input.zona === 'rural' || input.zona === 'urbana' ? input.zona : null,
    profissao: input.profissao ? String(input.profissao) : null,
    sexo: input.sexo === 'M' || input.sexo === 'F' ? input.sexo : null,
    vinculos,
    peticoesAnteriores: 0,
  }
}

export async function analisePrevidenciariaPeloChat(
  _supabase: ChatAcoesSupabase,
  opts: {
    userId: string
    officeId: string | null
    input: InputAnalisePrevidenciariaChat
  },
): Promise<
  | {
      ok: true
      texto: string
      resumoCalculos: string | null
      modo: string
    }
  | { ok: false; codigo: 'validacao' | 'cota' | 'erro'; mensagem: string }
> {
  const entrada = montarEntrada(opts.input)
  if (!entrada) {
    return {
      ok: false,
      codigo: 'validacao',
      mensagem:
        'Informe o benefício pretendido (ex.: aposentadoria por idade, BPC/LOAS, auxílio por incapacidade).',
    }
  }

  const cota = await checarEConsumirCota({
    userId: opts.userId,
    officeId: opts.officeId,
    tipo: 'mensagem',
    quantidade: 1,
  })
  if (!cota.ok) {
    return {
      ok: false,
      codigo: 'cota',
      mensagem: cota.message || 'Cota de mensagens esgotada para análise.',
    }
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    return {
      ok: false,
      codigo: 'erro',
      mensagem: 'IA indisponível no momento. Tente de novo em instantes.',
    }
  }

  try {
    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
    const resultado = await gerarAnalisePrevidenciaria({
      anthropic,
      entrada,
      userId: opts.userId,
      officeId: opts.officeId,
    })

    const calc = resultado.calculos
    let resumoCalculos: string | null = null
    if (calc) {
      const partes: string[] = []
      if (calc.tempo) {
        const anos = calc.tempo.anosCompletos ?? 0
        const meses = calc.tempo.mesesCompletos % 12
        partes.push(`tempo ${anos}a ${meses}m`)
      }
      if (calc.carencia) {
        partes.push(
          `carência ${calc.carencia.meses}/${calc.carencia.exigida} (${
            calc.carencia.suficiente ? 'ok' : 'insuficiente'
          })`,
        )
      }
      if (calc.idade?.anos != null) partes.push(`idade ${calc.idade.anos} anos`)
      resumoCalculos = partes.length ? partes.join(' · ') : null
    }

    const aviso =
      '\n\n_Estimativa sujeita à conferência do advogado. Não substitui análise documental completa._'

    return {
      ok: true,
      texto: `${resultado.texto.trim()}${aviso}`,
      resumoCalculos,
      modo: resultado.modo,
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Falha na análise'
    return { ok: false, codigo: 'erro', mensagem: msg }
  }
}
