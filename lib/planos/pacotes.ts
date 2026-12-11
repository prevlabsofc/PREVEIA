/**
 * Pacotes avulsos de cota (petições / mensagens).
 * Valem para o mês atual e NÃO renovam.
 */

export type PacotePeticoesQtd = 10 | 20 | 30 | 40 | 50 | 80 | 100 | 150 | 200
export type PacoteMensagensQtd = 300 | 500 | 1000 | 2000

/** Preços petições extras (R$). */
export const PRECOS_PACOTE_PETICOES: Record<PacotePeticoesQtd, number> = {
  10: 29,
  20: 55,
  30: 79,
  40: 99,
  50: 119,
  80: 179,
  100: 219,
  150: 299,
  200: 379,
}

/** Preços mensagens extras (R$). */
export const PRECOS_PACOTE_MENSAGENS: Record<PacoteMensagensQtd, number> = {
  300: 19,
  500: 29,
  1000: 49,
  2000: 89,
}

export const OPCOES_PACOTE_PETICOES = Object.keys(PRECOS_PACOTE_PETICOES).map(
  Number,
) as PacotePeticoesQtd[]

export const OPCOES_PACOTE_MENSAGENS = Object.keys(PRECOS_PACOTE_MENSAGENS).map(
  Number,
) as PacoteMensagensQtd[]

export type PacoteAvulsoDef = {
  id: string
  tipo: 'peticao' | 'mensagem' | 'anexo' | 'contrato_ia'
  quantidade: number
  precoBrl: number
  label: string
}

export function pacotePeticoes(qtd: number): PacoteAvulsoDef | null {
  const preco = PRECOS_PACOTE_PETICOES[qtd as PacotePeticoesQtd]
  if (preco == null) return null
  return {
    id: `peticoes_${qtd}`,
    tipo: 'peticao',
    quantidade: qtd,
    precoBrl: preco,
    label: `+${qtd} petições`,
  }
}

export function pacoteMensagens(qtd: number): PacoteAvulsoDef | null {
  const preco = PRECOS_PACOTE_MENSAGENS[qtd as PacoteMensagensQtd]
  if (preco == null) return null
  return {
    id: `mensagens_${qtd}`,
    tipo: 'mensagem',
    quantidade: qtd,
    precoBrl: preco,
    label: `+${qtd} mensagens`,
  }
}

/** Resolve pacote por id (`peticoes_50`, `mensagens_500`) ou tipo+qtd. */
export function resolverPacote(opts: {
  pacoteId?: string | null
  tipo?: 'peticoes' | 'mensagens' | 'peticao' | 'mensagem' | null
  qtd?: number | null
}): PacoteAvulsoDef | null {
  const id = String(opts.pacoteId || '').trim().toLowerCase()
  if (id) {
    const mPet = /^peticoes_(\d+)$/.exec(id)
    if (mPet) return pacotePeticoes(Number(mPet[1]))
    const mMsg = /^mensagens_(\d+)$/.exec(id)
    if (mMsg) return pacoteMensagens(Number(mMsg[1]))
  }

  const qtd = Number(opts.qtd)
  if (!Number.isFinite(qtd) || qtd <= 0) return null

  const tipo = String(opts.tipo || '').toLowerCase()
  if (tipo === 'peticoes' || tipo === 'peticao') return pacotePeticoes(qtd)
  if (tipo === 'mensagens' || tipo === 'mensagem') return pacoteMensagens(qtd)
  return null
}

export function urlCheckoutPacote(opts: {
  tipo: 'peticoes' | 'mensagens'
  qtd: number
}): string {
  const q = new URLSearchParams({
    pacote: opts.tipo,
    qtd: String(opts.qtd),
  })
  return `/checkout/pacote?${q.toString()}`
}
