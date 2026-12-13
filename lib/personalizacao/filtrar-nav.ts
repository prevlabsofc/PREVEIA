import {
  chaveFuncaoPorAtalho,
  chaveFuncaoPorRota,
  MSG_FUNCAO_DESATIVADA,
} from './funcoes'
import { isFuncaoAtiva } from './get-funcoes-ativas'
import type { FuncoesAtivasMap } from './tipos'

export { MSG_FUNCAO_DESATIVADA }

export function filtrarPorFuncoes<T extends { href: string }>(
  items: T[],
  efetivo: FuncoesAtivasMap | null | undefined,
): T[] {
  if (!efetivo) return items
  return items.filter((item) => {
    const chave = chaveFuncaoPorRota(item.href)
    if (!chave) return true
    return isFuncaoAtiva(efetivo, chave)
  })
}

export function filtrarAtalhosPorFuncoes<T extends { id: string }>(
  items: T[],
  efetivo: FuncoesAtivasMap | null | undefined,
): T[] {
  if (!efetivo) return items
  return items.filter((item) => {
    const chave = chaveFuncaoPorAtalho(item.id)
    if (!chave) return true
    return isFuncaoAtiva(efetivo, chave)
  })
}
