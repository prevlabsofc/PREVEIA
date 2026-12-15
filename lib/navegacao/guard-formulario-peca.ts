/** Guarda global: formulário de peça com alterações não salvas. */

export type AcaoSaidaPendente = () => void

type GuardAtivo = {
  sujo: () => boolean
  aoSalvarESair: () => Promise<boolean>
  aoDescartarESair: () => void
  abrirModal: (acao: AcaoSaidaPendente) => void
}

let guard: GuardAtivo | null = null

export function registrarGuardFormularioPeca(g: GuardAtivo | null): void {
  guard = g
}

export function formularioPecaBloqueiaNavegacao(): boolean {
  return Boolean(guard?.sujo())
}

/** Executa a navegação ou delega ao modal do formulário aberto. */
export function navegarComGuardFormularioPeca(acao: AcaoSaidaPendente): void {
  if (!guard?.sujo()) {
    acao()
    return
  }
  guard.abrirModal(acao)
}

export async function salvarFormularioPecaComGuard(): Promise<boolean> {
  if (!guard) return true
  return guard.aoSalvarESair()
}