/**
 * Mapeamento UF → Tribunal Regional Federal (competência territorial).
 * Fonte: divisão oficial das 6 regiões da Justiça Federal.
 */

export type TrfCodigo = 'TRF1' | 'TRF2' | 'TRF3' | 'TRF4' | 'TRF5' | 'TRF6'

export const TRFS: { codigo: TrfCodigo; nome: string; ufs: string[] }[] = [
  {
    codigo: 'TRF1',
    nome: '1ª Região',
    ufs: [
      'AC', 'AM', 'AP', 'BA', 'DF', 'GO', 'MA', 'MT', 'PA', 'PI', 'RO', 'RR', 'TO',
    ],
  },
  { codigo: 'TRF2', nome: '2ª Região', ufs: ['RJ', 'ES'] },
  { codigo: 'TRF3', nome: '3ª Região', ufs: ['SP', 'MS'] },
  { codigo: 'TRF4', nome: '4ª Região', ufs: ['PR', 'SC', 'RS'] },
  { codigo: 'TRF5', nome: '5ª Região', ufs: ['AL', 'CE', 'PB', 'PE', 'RN', 'SE'] },
  { codigo: 'TRF6', nome: '6ª Região', ufs: ['MG'] },
]

const UF_PARA_TRF: Record<string, TrfCodigo> = (() => {
  const map: Record<string, TrfCodigo> = {}
  for (const t of TRFS) {
    for (const uf of t.ufs) map[uf] = t.codigo
  }
  return map
})()

/** Retorna TRF1…TRF6 para a UF do cliente, ou null se UF inválida. */
export function trfPorUf(uf: string | null | undefined): TrfCodigo | null {
  const key = String(uf || '').trim().toUpperCase()
  if (!key) return null
  return UF_PARA_TRF[key] || null
}

export function labelTrf(codigo: string | null | undefined): string {
  const c = String(codigo || '').trim().toUpperCase()
  const hit = TRFS.find((t) => t.codigo === c)
  if (!hit) return c || ''
  return `${hit.codigo} — ${hit.nome}`
}

export function listarCodigosTrf(): TrfCodigo[] {
  return TRFS.map((t) => t.codigo)
}
