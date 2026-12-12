/**
 * Teste fixo de regressão de petições (F3-09).
 * Compara texto gerado com itens obrigatórios esperados (presença).
 */

export const TAXA_MINIMA_REGRESSAO = 0.9

export type EsperadoRegressao = {
  teses: string[]
  base_legal: string[]
  pedidos: string[]
  numeros: Record<string, string | number>
}

export type EntradaRegressao = Record<string, unknown>

export type CasoRegressao = {
  codigo: string
  titulo: string
  agent_type: string
  entrada: EntradaRegressao
  esperado: EsperadoRegressao
  validado_por_fernando: boolean
  ativo: boolean
  ordem: number
  notas?: string | null
}

export type ItemCheck = {
  tipo: 'tese' | 'base_legal' | 'pedido' | 'numero'
  esperado: string
  ok: boolean
  detalhe?: string
}

export type ResultadoCasoRegressao = {
  codigo: string
  titulo: string
  ok: boolean
  checks: ItemCheck[]
  acertos: number
  total: number
  taxa: number
  erroGeracao?: string
}

function normalizarTexto(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/** Mapa de aliases de teses → padrões a buscar no texto. */
const TESE_PADROES: Record<string, RegExp[]> = {
  tese_carencia_sm_rural: [
    /car[eê]ncia/i,
    /adis?\s*2\.?110/i,
    /2\.?111/i,
  ],
  segurada_especial: [/segurad[oa]\s+especial/i, /economia\s+familiar/i],
  prova_material_testemunhal: [
    /prova\s+material/i,
    /prova\s+testemunhal/i,
    /tema\s*533/i,
  ],
  economia_familiar: [/economia\s+familiar/i],
}

function textoContem(haystack: string, needle: string): boolean {
  const h = normalizarTexto(haystack)
  const n = normalizarTexto(needle)
  if (!n) return true
  if (h.includes(n)) return true
  // Match flexível por tokens significativos
  const tokens = n.split(' ').filter((t) => t.length > 3)
  if (tokens.length >= 2) {
    return tokens.every((t) => h.includes(t))
  }
  return false
}

function parseEsperado(raw: unknown): EsperadoRegressao {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const numerosRaw =
    o.numeros && typeof o.numeros === 'object'
      ? (o.numeros as Record<string, string | number>)
      : {}
  return {
    teses: Array.isArray(o.teses) ? o.teses.map(String) : [],
    base_legal: Array.isArray(o.base_legal) ? o.base_legal.map(String) : [],
    pedidos: Array.isArray(o.pedidos) ? o.pedidos.map(String) : [],
    numeros: numerosRaw,
  }
}

/**
 * Verifica presença de teses, citações/base legal, pedidos e números no texto.
 */
export function compararComEsperado(
  texto: string,
  esperadoRaw: unknown,
): { checks: ItemCheck[]; acertos: number; total: number; taxa: number; ok: boolean } {
  const esperado = parseEsperado(esperadoRaw)
  const checks: ItemCheck[] = []

  for (const tese of esperado.teses) {
    const key = tese.toLowerCase().trim()
    const padroes = TESE_PADROES[key]
    let ok = false
    if (padroes) {
      ok = padroes.some((re) => re.test(texto))
    } else {
      ok = textoContem(texto, tese.replace(/_/g, ' '))
    }
    checks.push({
      tipo: 'tese',
      esperado: tese,
      ok,
      detalhe: ok ? 'presente' : 'não encontrada',
    })
  }

  for (const base of esperado.base_legal) {
    const ok = textoContem(texto, base)
    checks.push({
      tipo: 'base_legal',
      esperado: base,
      ok,
      detalhe: ok ? 'citação encontrada' : 'citação ausente',
    })
  }

  for (const pedido of esperado.pedidos) {
    const ok = textoContem(texto, pedido)
    checks.push({
      tipo: 'pedido',
      esperado: pedido,
      ok,
      detalhe: ok ? 'presente' : 'ausente',
    })
  }

  for (const [chave, valor] of Object.entries(esperado.numeros || {})) {
    const str = String(valor)
    const ok =
      textoContem(texto, str) ||
      texto.includes(str.replace(/\./g, '')) ||
      // meses_beneficio: 4 → "120 dias" ou "4" meses
      (chave === 'meses_beneficio' &&
        (/\b120\s*dias\b/i.test(texto) || /\b4\s*meses?\b/i.test(texto)))
    checks.push({
      tipo: 'numero',
      esperado: `${chave}=${str}`,
      ok,
      detalhe: ok ? 'bate' : 'não bate',
    })
  }

  const total = checks.length
  const acertos = checks.filter((c) => c.ok).length
  const taxa = total === 0 ? 0 : acertos / total
  return {
    checks,
    acertos,
    total,
    taxa,
    ok: total > 0 && taxa >= 1,
  }
}

export function resumirRun(
  resultados: ResultadoCasoRegressao[],
  taxaMinima = TAXA_MINIMA_REGRESSAO,
): {
  total_casos: number
  casos_ok: number
  taxa_acerto: number
  passou: boolean
  mensagem: string
} {
  const total = resultados.length
  const casos_ok = resultados.filter((r) => r.ok).length
  const taxa_acerto = total === 0 ? 0 : Math.round((casos_ok / total) * 10000) / 10000
  const passou = total > 0 && taxa_acerto >= taxaMinima
  const mensagem = passou
    ? `Regressão OK: ${(taxa_acerto * 100).toFixed(1)}% de acerto (≥ ${(taxaMinima * 100).toFixed(0)}%).`
    : `Não ativar: taxa de acerto ${(taxa_acerto * 100).toFixed(1)}% abaixo do mínimo ${(taxaMinima * 100).toFixed(0)}%.`
  return { total_casos: total, casos_ok, taxa_acerto, passou, mensagem }
}

export function casoTemEntradaUtil(entrada: EntradaRegressao): boolean {
  const nome = String(entrada.nome || entrada.nome_completo || '').trim()
  return nome.length > 0
}
