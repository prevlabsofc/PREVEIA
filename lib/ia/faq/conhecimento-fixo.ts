/**
 * Conhecimento fixo cacheável: carências, idades e valores do ano
 * lidos da base jurídica vigente (tipo valor / regra.* / valor.*).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { itensVigentes, type BaseJuridicaItem } from '@/lib/base-juridica'
import {
  carregarValoresRegras,
  obterNumero,
} from '@/lib/calculos-previdenciarios/fonte-regras'
import { CHAVES_CALCULO } from '@/lib/calculos-previdenciarios/tipos'
import type { Database } from '@/lib/supabase/database.types'

type Client = SupabaseClient<Database>

const ROTULOS: Array<{ chave: string; rotulo: string }> = [
  { chave: CHAVES_CALCULO.salarioMinimo, rotulo: 'Salário mínimo' },
  { chave: CHAVES_CALCULO.tetoInss, rotulo: 'Teto INSS' },
  {
    chave: CHAVES_CALCULO.carenciaAposentadoriaIdade,
    rotulo: 'Carência aposentadoria por idade (meses)',
  },
  {
    chave: CHAVES_CALCULO.carenciaAposentadoriaTempo,
    rotulo: 'Carência aposentadoria por tempo (meses)',
  },
  {
    chave: CHAVES_CALCULO.carenciaAuxilioDoenca,
    rotulo: 'Carência auxílio-doença / incapacidade temporária (meses)',
  },
  {
    chave: CHAVES_CALCULO.carenciaSalarioMaternidade,
    rotulo: 'Carência salário-maternidade (meses)',
  },
  {
    chave: CHAVES_CALCULO.idadeMinimaAposentadoriaHomem,
    rotulo: 'Idade mínima aposentadoria — homem',
  },
  {
    chave: CHAVES_CALCULO.idadeMinimaAposentadoriaMulher,
    rotulo: 'Idade mínima aposentadoria — mulher',
  },
]

function formatarNumero(n: number): string {
  if (Number.isInteger(n)) return String(n)
  return n.toLocaleString('pt-BR', { maximumFractionDigits: 2 })
}

/**
 * Monta texto estável para o bloco cacheável do system prompt do chat.
 */
export function formatarConhecimentoFixo(opts: {
  mapa: Readonly<Record<string, number>>
  itensExtra?: BaseJuridicaItem[]
  ano?: number
}): string {
  const ano = opts.ano ?? new Date().getFullYear()
  const linhas: string[] = [
    `CONHECIMENTO FIXO VIGENTE (${ano}) — carências, idades e valores da base jurídica (não invente números fora desta lista):`,
  ]

  let algum = false
  for (const { chave, rotulo } of ROTULOS) {
    const n = obterNumero(opts.mapa, chave)
    if (n == null) continue
    linhas.push(`- ${rotulo}: ${formatarNumero(n)} [${chave}]`)
    algum = true
  }

  // Demais valores/regras vigentes não listados acima (estáveis, por identificador).
  const chavesUsadas = new Set(ROTULOS.map((r) => r.chave))
  const extras = Object.entries(opts.mapa)
    .filter(([k]) => !chavesUsadas.has(k))
    .sort(([a], [b]) => a.localeCompare(b))
  for (const [chave, n] of extras.slice(0, 40)) {
    linhas.push(`- ${chave}: ${formatarNumero(n)}`)
    algum = true
  }

  if (opts.itensExtra?.length) {
    for (const it of opts.itensExtra.slice(0, 20)) {
      if (it.tipo !== 'valor') continue
      const id = it.identificador.toLowerCase().replace(/\s+/g, '_')
      if (opts.mapa[id] != null || opts.mapa[`valor.${id}`] != null) continue
      if (it.ementa) {
        linhas.push(`- ${it.identificador}: ${it.ementa.slice(0, 120)}`)
        algum = true
      }
    }
  }

  if (!algum) {
    linhas.push(
      '- (nenhum valor/regra vigente cadastrado — não cite carências/idades/valores inventados)',
    )
  }

  return linhas.join('\n')
}

export async function carregarConhecimentoFixoCacheavel(opts?: {
  client?: Client
}): Promise<{ texto: string; error: string | null }> {
  const { mapa, error } = await carregarValoresRegras({ client: opts?.client })
  let itensExtra: BaseJuridicaItem[] = []
  if (!error) {
    const res = await itensVigentes({
      tipo: 'valor',
      limit: 80,
      client: opts?.client,
    })
    itensExtra = res.itens
  }
  return {
    texto: formatarConhecimentoFixo({ mapa, itensExtra }),
    error,
  }
}
