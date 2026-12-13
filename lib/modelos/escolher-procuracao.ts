/**
 * Escolha determinística do tipo de procuração (não usa IA).
 */

import type { EscolhaProcuracao, TipoProcuracao } from '@/lib/modelos/tipos-base'

export type InputEscolhaProcuracao = {
  /** Idade em anos completos; null se desconhecida. */
  idade: number | null
  curatela?: boolean | null
  sabeAssinar?: boolean | null
  /** Preferência do advogado quando ambíguo. */
  forcar?: TipoProcuracao | null
}

/**
 * Regras:
 * - idade < 16 ou curatela → menor/incapaz (representado)
 * - 16 ≤ idade < 18 → menor/incapaz (assistido)
 * - sabe assinar = não → a rogo
 * - senão → adulto
 * - se mais de uma regra (ex.: menor + analfabeto) → perguntar
 */
export function escolherProcuracao(
  input: InputEscolhaProcuracao,
): EscolhaProcuracao {
  if (input.forcar) {
    return {
      ok: true,
      chave: input.forcar,
      motivo: 'Escolha manual do advogado',
      assistido:
        input.forcar === 'procuracao-menor-incapaz' &&
        input.idade != null &&
        input.idade >= 16 &&
        input.idade < 18,
    }
  }

  const candidatos: Array<{ chave: TipoProcuracao; motivo: string; assistido?: boolean }> =
    []

  const curatela = input.curatela === true
  const idade = input.idade
  const menor16 = idade != null && idade < 16
  const entre16e18 = idade != null && idade >= 16 && idade < 18
  const naoAssina = input.sabeAssinar === false

  if (menor16 || curatela) {
    candidatos.push({
      chave: 'procuracao-menor-incapaz',
      motivo: curatela
        ? 'Cliente sob curatela/interdição'
        : 'Cliente com menos de 16 anos',
      assistido: false,
    })
  } else if (entre16e18) {
    candidatos.push({
      chave: 'procuracao-menor-incapaz',
      motivo: 'Cliente entre 16 e 18 anos (menor assistido)',
      assistido: true,
    })
  }

  if (naoAssina) {
    candidatos.push({
      chave: 'procuracao-a-rogo',
      motivo: 'Cliente não sabe assinar',
    })
  }

  // Adulto só se nenhuma outra regra
  if (!candidatos.length) {
    if (idade == null && input.sabeAssinar == null && input.curatela == null) {
      return {
        ok: false,
        ambiguo: false,
        mensagem:
          'Informe idade (ou data de nascimento), se sabe assinar e se há curatela para escolher a procuração.',
      }
    }
    return {
      ok: true,
      chave: 'procuracao-adulto',
      motivo: 'Cliente maior capaz que assina',
    }
  }

  // Ambíguo: menor + a rogo
  const unicos = new Map<TipoProcuracao, (typeof candidatos)[0]>()
  for (const c of candidatos) {
    if (!unicos.has(c.chave)) unicos.set(c.chave, c)
  }

  if (unicos.size > 1) {
    const opcoes = [...unicos.keys()]
    const motivos = [...unicos.values()].map((c) => c.motivo)
    return {
      ok: false,
      ambiguo: true,
      opcoes,
      motivos,
      mensagem: `Há mais de uma procuração possível (${motivos.join('; ')}). Qual deseja usar?`,
    }
  }

  const unico = [...unicos.values()][0]!
  return {
    ok: true,
    chave: unico.chave,
    motivo: unico.motivo,
    assistido: unico.assistido,
  }
}

/** Idade em anos a partir de YYYY-MM-DD ou Date. */
export function calcularIdade(
  dataNascimento: string | Date | null | undefined,
  ref: Date = new Date(),
): number | null {
  if (!dataNascimento) return null
  const d =
    typeof dataNascimento === 'string'
      ? new Date(dataNascimento.includes('T') ? dataNascimento : `${dataNascimento}T12:00:00`)
      : dataNascimento
  if (Number.isNaN(d.getTime())) return null
  let idade = ref.getFullYear() - d.getFullYear()
  const m = ref.getMonth() - d.getMonth()
  if (m < 0 || (m === 0 && ref.getDate() < d.getDate())) idade -= 1
  return idade >= 0 && idade < 150 ? idade : null
}
