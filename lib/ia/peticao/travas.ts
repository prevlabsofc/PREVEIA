/**
 * Travas antes de mostrar:
 * - plano incompleto → refaz só o plano (orquestrado no pipeline)
 * - verificador por código: pedido↔tese↔fatos; fatos nos dados
 * - checklist por tese
 * - citações via base jurídica
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { verificarCitacoesPeticao } from './citacoes'
import {
  textoTemDadoSensivelDigitado,
  type MapaPlaceholders,
} from './placeholders'
import type {
  ExtracaoPeticao,
  PlanoPeticao,
  ResultadoTravas,
  SecoesRedacao,
  SecaoProblema,
} from './tipos'

type Client = SupabaseClient<Database>

function corpusDados(
  extracao: ExtracaoPeticao,
  formJson: string,
): string {
  return [
    formJson,
    JSON.stringify(extracao.cliente),
    ...extracao.fatosBrutos,
    ...extracao.anexos.map((a) => `${a.titulo} ${a.resumo}`),
  ]
    .join('\n')
    .toLowerCase()
}

function tokensSignificativos(texto: string): string[] {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 5)
}

/** Heurística: fato deve ter overlap lexical com dados do cliente/anexos. */
function fatoCobertPorDados(fato: string, corpus: string): boolean {
  const tokens = tokensSignificativos(fato)
  if (!tokens.length) return true
  let hits = 0
  for (const t of tokens.slice(0, 12)) {
    if (corpus.includes(t)) hits += 1
  }
  return hits >= Math.min(2, tokens.length)
}

export function verificarPlanoCodigo(
  plano: PlanoPeticao,
  extracao: ExtracaoPeticao,
  formJson: string,
): Array<{ secao: SecaoProblema; motivo: string }> {
  const problemas: Array<{ secao: SecaoProblema; motivo: string }> = []
  const fatoIds = new Set(plano.fatos.map((f) => f.id))
  const teseIds = new Set(plano.teses.map((t) => t.id))
  const corpus = corpusDados(extracao, formJson)

  for (const p of plano.pedidos) {
    if (!teseIds.has(p.teseId)) {
      problemas.push({
        secao: 'pedidos',
        motivo: `Pedido ${p.id} referencia tese inexistente ${p.teseId}`,
      })
    }
  }

  for (const t of plano.teses) {
    if (!t.baseLegal.trim()) {
      problemas.push({
        secao: 'tese',
        motivo: `Tese ${t.id} sem dispositivo legal da base`,
      })
    }
    if (!t.enunciado.trim()) {
      problemas.push({
        secao: 'tese',
        motivo: `Tese ${t.id} sem enunciado/argumento`,
      })
    }
    for (const fid of t.fatos) {
      if (!fatoIds.has(fid)) {
        problemas.push({
          secao: 'tese',
          motivo: `Tese ${t.id} apoia-se em fato inexistente ${fid}`,
        })
      }
    }
    if (!t.fatos.length) {
      problemas.push({
        secao: 'tese',
        motivo: `Tese ${t.id} sem ligação a fatos`,
      })
    }
  }

  for (const f of plano.fatos) {
    if (!fatoCobertPorDados(f.texto, corpus)) {
      problemas.push({
        secao: 'fatos',
        motivo: `Fato ${f.id} não encontra respaldo nos dados do cliente/anexos`,
      })
    }
  }

  return problemas
}

export function verificarSecoesCodigo(
  secoes: SecoesRedacao,
  plano: PlanoPeticao,
  mapa: MapaPlaceholders,
): Array<{ secao: SecaoProblema; motivo: string }> {
  const problemas: Array<{ secao: SecaoProblema; motivo: string }> = []

  if (!secoes.qualificacao.trim()) {
    problemas.push({ secao: 'qualificacao', motivo: 'Qualificação vazia' })
  }
  if (!secoes.fatos.trim()) {
    problemas.push({ secao: 'fatos', motivo: 'Seção de fatos vazia' })
  }
  if (!secoes.fundamentacao.trim()) {
    problemas.push({
      secao: 'fundamentacao',
      motivo: 'Fundamentação vazia',
    })
  }
  if (!secoes.pedidos.trim()) {
    problemas.push({ secao: 'pedidos', motivo: 'Pedidos vazios' })
  }

  for (const secao of [
    secoes.qualificacao,
    secoes.fatos,
    secoes.fundamentacao,
    secoes.pedidos,
  ]) {
    for (const motivo of textoTemDadoSensivelDigitado(secao, mapa)) {
      problemas.push({ secao: 'qualificacao', motivo })
    }
  }

  // Checklist: cada tese deve aparecer de alguma forma na fundamentação
  for (const t of plano.teses) {
    const trecho = t.baseLegal.slice(0, 40).toLowerCase()
    if (
      trecho.length >= 8 &&
      !secoes.fundamentacao.toLowerCase().includes(trecho.toLowerCase())
    ) {
      // aceita match parcial do dispositivo
      const nums = trecho.replace(/\D+/g, '')
      if (nums.length >= 3 && !secoes.fundamentacao.includes(nums)) {
        problemas.push({
          secao: 'tese',
          motivo: `Fundamentação não desenvolve base legal da tese ${t.id} (${t.baseLegal})`,
        })
      }
    }
  }

  return problemas
}

export async function aplicarTravas(opts: {
  plano: PlanoPeticao
  secoes: SecoesRedacao
  extracao: ExtracaoPeticao
  formJson: string
  mapa: MapaPlaceholders
  tentativasEsgotadas: boolean
  client?: Client
}): Promise<ResultadoTravas> {
  const problemas = [
    ...verificarPlanoCodigo(opts.plano, opts.extracao, opts.formJson),
    ...verificarSecoesCodigo(opts.secoes, opts.plano, opts.mapa),
  ]

  const textoFull = [
    opts.secoes.qualificacao,
    opts.secoes.fatos,
    opts.secoes.fundamentacao,
    opts.secoes.pedidos,
  ].join('\n')

  const cit = await verificarCitacoesPeticao(textoFull, {
    client: opts.client,
  })
  const avisosCitacao = cit.avisos

  // Citações fora da base NÃO bloqueiam a peça — disparam aviso Prompt K
  // (já em avisosCitacao). Só registramos problema se quiser refação de tese.
  if (cit.foraDaBase.length > 0) {
    problemas.push({
      secao: 'citacoes',
      motivo: `${cit.foraDaBase.length} citação(ões) fora da base vigente`,
    })
  }

  const bloqueantes = problemas.filter((p) => p.secao !== 'citacoes')

  return {
    ok: bloqueantes.length === 0,
    problemas,
    marcarRevisaoHumana: opts.tentativasEsgotadas && bloqueantes.length > 0,
    avisosCitacao,
  }
}
