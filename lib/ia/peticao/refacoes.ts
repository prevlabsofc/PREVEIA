import type { RefacaoRegistro, SecaoProblema } from './tipos'

/** Registra refações (motivo) para melhorar o prompt depois. */
export function criarLogRefacoes() {
  const itens: RefacaoRegistro[] = []

  function registrar(secao: SecaoProblema, motivo: string, tentativa: number) {
    const registro: RefacaoRegistro = {
      secao,
      motivo,
      tentativa,
      em: new Date().toISOString(),
    }
    itens.push(registro)
    console.info(
      `[PETICAO_HIBRIDA][REFACAO] secao=${secao} tentativa=${tentativa} motivo=${motivo}`,
    )
    return registro
  }

  return {
    registrar,
    listar: () => [...itens],
  }
}

export type LogRefacoes = ReturnType<typeof criarLogRefacoes>
