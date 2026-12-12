/**
 * Pacotes avulsos de cota (petições / mensagens / armazenamento).
 * Petições e mensagens: valem para o mês atual e NÃO renovam.
 * Armazenamento: +10 GB por R$ 9,90/mês (recorrente).
 *
 * Pix = preço cheio (InfinitePay). Cartão = taxa Asaas repassada.
 */

export type PacotePeticoesQtd = 10 | 20 | 30 | 40 | 50 | 80 | 100 | 150 | 200
export type PacoteMensagensQtd = 300 | 500 | 1000 | 2000

/** Preços petições extras (R$) — Pix / preço base. */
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

/** Preços mensagens extras (R$) — Pix / preço base. */
export const PRECOS_PACOTE_MENSAGENS: Record<PacoteMensagensQtd, number> = {
  300: 19,
  500: 29,
  1000: 49,
  2000: 89,
}

/** +10 GB de armazenamento — R$ 9,90/mês. */
export const PACOTE_ARMAZENAMENTO_GB = 10
export const PRECO_PACOTE_ARMAZENAMENTO_BRL = 9.9

export const OPCOES_PACOTE_PETICOES = Object.keys(PRECOS_PACOTE_PETICOES).map(
  Number,
) as PacotePeticoesQtd[]

export const OPCOES_PACOTE_MENSAGENS = Object.keys(PRECOS_PACOTE_MENSAGENS).map(
  Number,
) as PacoteMensagensQtd[]

export type PacoteTipo =
  | 'peticao'
  | 'mensagem'
  | 'anexo'
  | 'contrato_ia'
  | 'armazenamento'

export type PacoteAvulsoDef = {
  id: string
  tipo: PacoteTipo
  quantidade: number
  precoBrl: number
  label: string
  /** true = cobrança mensal (armazenamento). */
  recorrente?: boolean
}

/**
 * Preço no cartão (Asaas) com taxa repassada:
 * (0,94 × preço + 0,49) / 0,9101
 */
export function precoNoCartao(precoPixBrl: number): number {
  const n = Number(precoPixBrl) || 0
  const bruto = (0.94 * n + 0.49) / 0.9101
  return Math.round(bruto * 100) / 100
}

export function formatarPrecoBrl(n: number): string {
  return n.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  })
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

/** Pacote mensal de +10 GB. */
export function pacoteArmazenamento(): PacoteAvulsoDef {
  return {
    id: `armazenamento_${PACOTE_ARMAZENAMENTO_GB}gb`,
    tipo: 'armazenamento',
    quantidade: PACOTE_ARMAZENAMENTO_GB,
    precoBrl: PRECO_PACOTE_ARMAZENAMENTO_BRL,
    label: `+${PACOTE_ARMAZENAMENTO_GB} GB de armazenamento`,
    recorrente: true,
  }
}

/** Resolve pacote por id (`peticoes_50`, `mensagens_500`, `armazenamento_10gb`) ou tipo+qtd. */
export function resolverPacote(opts: {
  pacoteId?: string | null
  tipo?:
    | 'peticoes'
    | 'mensagens'
    | 'peticao'
    | 'mensagem'
    | 'armazenamento'
    | null
  qtd?: number | null
}): PacoteAvulsoDef | null {
  const id = String(opts.pacoteId || '').trim().toLowerCase()
  if (id) {
    const mPet = /^peticoes_(\d+)$/.exec(id)
    if (mPet) return pacotePeticoes(Number(mPet[1]))
    const mMsg = /^mensagens_(\d+)$/.exec(id)
    if (mMsg) return pacoteMensagens(Number(mMsg[1]))
    if (
      id === 'armazenamento_10gb' ||
      id === 'armazenamento' ||
      id === `armazenamento_${PACOTE_ARMAZENAMENTO_GB}gb`
    ) {
      return pacoteArmazenamento()
    }
  }

  const tipo = String(opts.tipo || '').toLowerCase()
  if (tipo === 'armazenamento') return pacoteArmazenamento()

  const qtd = Number(opts.qtd)
  if (!Number.isFinite(qtd) || qtd <= 0) return null

  if (tipo === 'peticoes' || tipo === 'peticao') return pacotePeticoes(qtd)
  if (tipo === 'mensagens' || tipo === 'mensagem') return pacoteMensagens(qtd)
  return null
}

export function urlCheckoutPacote(opts: {
  tipo: 'peticoes' | 'mensagens' | 'armazenamento'
  qtd?: number
}): string {
  const q = new URLSearchParams({ pacote: opts.tipo })
  if (opts.tipo !== 'armazenamento' && opts.qtd != null) {
    q.set('qtd', String(opts.qtd))
  }
  return `/checkout/pacote?${q.toString()}`
}

/** Lista comercial completa para Meu plano / checkout. */
export function listarPacotesComerciais(): {
  peticoes: PacoteAvulsoDef[]
  mensagens: PacoteAvulsoDef[]
  armazenamento: PacoteAvulsoDef
} {
  return {
    peticoes: OPCOES_PACOTE_PETICOES.map((q) => pacotePeticoes(q)!),
    mensagens: OPCOES_PACOTE_MENSAGENS.map((q) => pacoteMensagens(q)!),
    armazenamento: pacoteArmazenamento(),
  }
}
