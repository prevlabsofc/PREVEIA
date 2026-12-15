/**
 * Aplica TRF e subseção a partir do município/UF do cliente (autor).
 * Usado nos formulários de petição ao mudar endereço/CEP/cliente.
 */

import { sugerirSubsecaoJudiciaria } from '@/lib/jurisdicao/subsecoes'
import { trfPorUf, type TrfCodigo } from '@/lib/jurisdicao/trf'

export type PatchJurisdicao = {
  trf?: TrfCodigo | ''
  subsecao_judiciaria?: string
  /** true = subseção não mapeada → UI deve permitir digitar + aviso */
  subsecaoNaoMapeada?: boolean
}

/**
 * Dado município/UF, retorna TRF automático e subseção (se mapeada).
 * Não sobrescreve TRF/subseção se `manterManuais` e já houver valor — o caller decide.
 */
export function resolverJurisdicaoPorEndereco(
  municipio: string | null | undefined,
  uf: string | null | undefined,
): PatchJurisdicao {
  const mun = String(municipio || '').trim()
  const ufKey = String(uf || '').trim().toUpperCase()
  const trf = trfPorUf(ufKey) || ''
  if (!mun || !ufKey) {
    return { trf, subsecao_judiciaria: '', subsecaoNaoMapeada: false }
  }
  const sub = sugerirSubsecaoJudiciaria(mun, ufKey)
  if (sub) {
    return { trf, subsecao_judiciaria: sub, subsecaoNaoMapeada: false }
  }
  return { trf, subsecao_judiciaria: '', subsecaoNaoMapeada: true }
}
