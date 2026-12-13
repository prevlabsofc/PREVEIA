/**
 * Formata valores em reais com extenso (pt-BR).
 * Ex.: 9200 → "R$ 9.200,00 (nove mil e duzentos reais)"
 */

const UNIDADES = [
  '',
  'um',
  'dois',
  'três',
  'quatro',
  'cinco',
  'seis',
  'sete',
  'oito',
  'nove',
  'dez',
  'onze',
  'doze',
  'treze',
  'quatorze',
  'quinze',
  'dezesseis',
  'dezessete',
  'dezoito',
  'dezenove',
] as const

const DEZENAS = [
  '',
  '',
  'vinte',
  'trinta',
  'quarenta',
  'cinquenta',
  'sessenta',
  'setenta',
  'oitenta',
  'noventa',
] as const

const CENTENAS = [
  '',
  'cento',
  'duzentos',
  'trezentos',
  'quatrocentos',
  'quinhentos',
  'seiscentos',
  'setecentos',
  'oitocentos',
  'novecentos',
] as const

function centenaPorExtenso(n: number): string {
  if (n === 0) return ''
  if (n === 100) return 'cem'
  if (n < 20) return UNIDADES[n] || ''
  if (n < 100) {
    const d = Math.floor(n / 10)
    const u = n % 10
    return u === 0 ? DEZENAS[d] : `${DEZENAS[d]} e ${UNIDADES[u]}`
  }
  const c = Math.floor(n / 100)
  const resto = n % 100
  if (resto === 0) return CENTENAS[c]
  return `${CENTENAS[c]} e ${centenaPorExtenso(resto)}`
}

function inteiroPorExtenso(n: number): string {
  if (n === 0) return 'zero'
  if (n < 0) return `menos ${inteiroPorExtenso(-n)}`

  const milhoes = Math.floor(n / 1_000_000)
  const milhares = Math.floor((n % 1_000_000) / 1000)
  const resto = n % 1000
  const partes: string[] = []

  if (milhoes > 0) {
    partes.push(
      milhoes === 1
        ? 'um milhão'
        : `${centenaPorExtenso(milhoes)} milhões`,
    )
  }
  if (milhares > 0) {
    if (milhares === 1) partes.push('mil')
    else partes.push(`${centenaPorExtenso(milhares)} mil`)
  }
  if (resto > 0) {
    // "nove mil e duzentos" / "mil e cem"; sem "e" em "mil duzentos e trinta"
    const usaE =
      partes.length > 0 && (resto < 100 || resto % 100 === 0)
    partes.push(
      usaE ? `e ${centenaPorExtenso(resto)}` : centenaPorExtenso(resto),
    )
  }

  return partes.join(' ')
}

/** Número monetário (centavos) → "nove mil e duzentos reais e cinquenta centavos" */
export function reaisPorExtenso(valor: number): string {
  if (!Number.isFinite(valor)) return ''
  const negativo = valor < 0
  const abs = Math.abs(valor)
  const inteiro = Math.floor(abs + 1e-9)
  const centavos = Math.round((abs - inteiro) * 100)

  let texto: string
  if (inteiro === 0 && centavos === 0) {
    texto = 'zero reais'
  } else if (inteiro === 0) {
    texto =
      centavos === 1
        ? 'um centavo'
        : `${inteiroPorExtenso(centavos)} centavos`
  } else {
    const reais =
      inteiro === 1 ? 'um real' : `${inteiroPorExtenso(inteiro)} reais`
    if (centavos === 0) {
      texto = reais
    } else if (centavos === 1) {
      texto = `${reais} e um centavo`
    } else {
      texto = `${reais} e ${inteiroPorExtenso(centavos)} centavos`
    }
  }
  return negativo ? `menos ${texto}` : texto
}

/** Formata "R$ 9.200,00 (nove mil e duzentos reais)" */
export function formatarHonorarioReais(valor: number | null | undefined): string {
  if (valor == null || !Number.isFinite(Number(valor))) return ''
  const n = Number(valor)
  const num = n.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return `${num} (${reaisPorExtenso(n)})`
}

/** Aceita "9200", "9.200,00", "R$ 9200" → number */
export function parseValorBrl(raw: unknown): number | null {
  if (raw == null || raw === '') return null
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw
  let s = String(raw).trim()
  if (!s) return null
  s = s.replace(/R\$\s?/gi, '').replace(/\s/g, '')
  if (s.includes(',') && s.includes('.')) {
    s = s.replace(/\./g, '').replace(',', '.')
  } else if (s.includes(',')) {
    s = s.replace(',', '.')
  }
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}
