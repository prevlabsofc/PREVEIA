/**
 * Endereçamento forense do JEF — texto padronizado (Fernando / SM rural).
 */

import {
  buscarRegistroSubsecao,
  formatarSubsecaoUf,
  MAPEAMENTO_SUBSECOES,
  nomeSubsecaoSemUf,
  normalizarChaveMunicipio,
  resolverNomeExatoJuizadoRegistro,
  type MapeamentoSubsecao,
} from '@/lib/jurisdicao/subsecoes'

export type ResultadoEnderecamentoJuizo = {
  texto: string
  pendencia?: string
  aConfirmar: boolean
}

const PLACEHOLDER_JUIZO =
  'AO JUÍZO DO JUIZADO ESPECIAL FEDERAL CÍVEL — [COMPLETAR: juízo competente]'

function registroPorSubsecaoManual(
  subsecaoManual: string,
  uf: string,
): MapeamentoSubsecao | null {
  const ufKey = String(uf || '').trim().toUpperCase()
  const cidade = nomeSubsecaoSemUf(subsecaoManual)
  if (!ufKey || !cidade) return null
  const key = normalizarChaveMunicipio(cidade)
  return (
    MAPEAMENTO_SUBSECOES.find(
      (m) =>
        m.uf.toUpperCase() === ufKey &&
        m.tem_subsecao &&
        normalizarChaveMunicipio(m.municipio) === key,
    ) ?? null
  )
}

/**
 * Resolve município/UF (e subseção manual opcional) → linha de endereçamento.
 */
export function resolverEnderecamentoJuizo(
  municipio: string,
  uf: string,
  subsecaoManual?: string | null,
): ResultadoEnderecamentoJuizo {
  const ufKey = String(uf || '').trim().toUpperCase()
  let reg = buscarRegistroSubsecao(municipio, ufKey)
  if (!reg) {
    const manual = String(subsecaoManual || '').trim()
    if (manual) {
      reg = registroPorSubsecaoManual(manual, ufKey)
    }
  }

  if (!reg) {
    const manual = String(subsecaoManual || '').trim()
    if (manual && ufKey) {
      const subFmt = formatarSubsecaoUf(manual, ufKey)
      return {
        texto: PLACEHOLDER_JUIZO,
        pendencia: `Município não mapeado; confira o juízo competente para a subseção ${subFmt}.`,
        aConfirmar: true,
      }
    }
    return {
      texto: PLACEHOLDER_JUIZO,
      pendencia:
        'Não há mapeamento de juízo para este município/UF. Informe a subseção judiciária ou complete o endereçamento.',
      aConfirmar: false,
    }
  }

  const { texto, aConfirmar } = resolverNomeExatoJuizadoRegistro(reg)
  if (!texto) {
    return {
      texto: PLACEHOLDER_JUIZO,
      pendencia: `Complete o endereçamento do juízo competente (${formatarSubsecaoUf(reg.subsecao, reg.uf)}).`,
      aConfirmar: true,
    }
  }

  return { texto, aConfirmar }
}