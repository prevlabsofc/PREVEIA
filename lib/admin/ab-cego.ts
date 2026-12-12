/**
 * Teste A/B às cegas (F3-08): critérios, médias e aceite Híbrido >= Sonnet.
 */

export const CRITERIOS_AB = [
  'fundamentacao',
  'fatos',
  'pedidos',
  'portugues',
  'citacoes',
] as const

export type CriterioAb = (typeof CRITERIOS_AB)[number]

export type NotasAb = Record<CriterioAb, number>

export type ModoAb = 'sonnet' | 'hibrido'

export const CRITERIO_LABELS: Record<CriterioAb, string> = {
  fundamentacao: 'Fundamentação',
  fatos: 'Fatos',
  pedidos: 'Pedidos',
  portugues: 'Português',
  citacoes: 'Citações',
}

export function notasVazias(): NotasAb {
  return {
    fundamentacao: 0,
    fatos: 0,
    pedidos: 0,
    portugues: 0,
    citacoes: 0,
  }
}

export function parseNotas(raw: unknown): NotasAb | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const out = notasVazias()
  for (const c of CRITERIOS_AB) {
    const n = Number(o[c])
    if (!Number.isFinite(n) || n < 0 || n > 10) return null
    out[c] = Math.round(n * 10) / 10
  }
  return out
}

/** Normaliza legado atual/hibrida → sonnet/hibrido. */
export function normalizarModo(v: string | null | undefined): ModoAb | null {
  const s = String(v || '').toLowerCase().trim()
  if (s === 'sonnet' || s === 'atual') return 'sonnet'
  if (s === 'hibrido' || s === 'hibrida') return 'hibrido'
  return null
}

export type AvaliacaoAbRow = {
  versao_a: string
  versao_b: string
  notas_a: unknown
  notas_b: unknown
  custo_a_brl: number | null
  custo_b_brl: number | null
  tempo_a_ms: number | null
  tempo_b_ms: number | null
  avaliado_em: string | null
}

export type MediaPorCriterio = Record<CriterioAb, number>

export type RelatorioModoAb = {
  modo: ModoAb
  n: number
  mediaPorCriterio: MediaPorCriterio
  mediaGeral: number
  custoMedio: number | null
  tempoMedioMs: number | null
}

export type RelatorioAbCego = {
  totalAvaliadas: number
  sonnet: RelatorioModoAb
  hibrido: RelatorioModoAb
  criterioAceiteOk: boolean
  mensagemAceite: string
  criteriosAbaixo: CriterioAb[]
}

function mediaCriterios(lista: NotasAb[]): MediaPorCriterio {
  const acc = notasVazias()
  if (lista.length === 0) return acc
  for (const n of lista) {
    for (const c of CRITERIOS_AB) acc[c] += n[c]
  }
  for (const c of CRITERIOS_AB) {
    acc[c] = Math.round((acc[c] / lista.length) * 100) / 100
  }
  return acc
}

function mediaGeralDe(m: MediaPorCriterio): number {
  let s = 0
  for (const c of CRITERIOS_AB) s += m[c]
  return Math.round((s / CRITERIOS_AB.length) * 100) / 100
}

function avg(nums: number[]): number | null {
  if (!nums.length) return null
  return Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10000) / 10000
}

function avgInt(nums: number[]): number | null {
  if (!nums.length) return null
  return Math.round(nums.reduce((a, b) => a + b, 0) / nums.length)
}

/**
 * Agrega notas por modo real (sonnet/hibrido), não por lado A/B.
 * Aceite: média híbrido >= média sonnet em TODOS os critérios.
 */
export function montarRelatorioAb(rows: AvaliacaoAbRow[]): RelatorioAbCego {
  const notasSonnet: NotasAb[] = []
  const notasHibrido: NotasAb[] = []
  const custoSonnet: number[] = []
  const custoHibrido: number[] = []
  const tempoSonnet: number[] = []
  const tempoHibrido: number[] = []

  for (const row of rows) {
    if (!row.avaliado_em) continue
    const na = parseNotas(row.notas_a)
    const nb = parseNotas(row.notas_b)
    if (!na || !nb) continue

    const ma = normalizarModo(row.versao_a)
    const mb = normalizarModo(row.versao_b)
    if (!ma || !mb) continue

    const push = (
      modo: ModoAb,
      notas: NotasAb,
      custo: number | null,
      tempo: number | null,
    ) => {
      if (modo === 'sonnet') {
        notasSonnet.push(notas)
        if (custo != null) custoSonnet.push(Number(custo))
        if (tempo != null) tempoSonnet.push(Number(tempo))
      } else {
        notasHibrido.push(notas)
        if (custo != null) custoHibrido.push(Number(custo))
        if (tempo != null) tempoHibrido.push(Number(tempo))
      }
    }

    push(ma, na, row.custo_a_brl, row.tempo_a_ms)
    push(mb, nb, row.custo_b_brl, row.tempo_b_ms)
  }

  const mediaS = mediaCriterios(notasSonnet)
  const mediaH = mediaCriterios(notasHibrido)

  const criteriosAbaixo: CriterioAb[] = []
  let criterioAceiteOk = notasSonnet.length > 0 && notasHibrido.length > 0
  for (const c of CRITERIOS_AB) {
    if (mediaH[c] < mediaS[c]) {
      criterioAceiteOk = false
      criteriosAbaixo.push(c)
    }
  }

  const mensagemAceite = !notasSonnet.length || !notasHibrido.length
    ? 'Avalie todos os casos com notas 0–10 antes de concluir.'
    : criterioAceiteOk
      ? 'Híbrido >= Sonnet em todos os critérios (100% da qualidade). Pode considerar ativar.'
      : `Não ativar: Híbrido ficou abaixo de Sonnet em: ${criteriosAbaixo
          .map((c) => CRITERIO_LABELS[c])
          .join(', ')}.`

  return {
    totalAvaliadas: Math.min(notasSonnet.length, notasHibrido.length),
    sonnet: {
      modo: 'sonnet',
      n: notasSonnet.length,
      mediaPorCriterio: mediaS,
      mediaGeral: mediaGeralDe(mediaS),
      custoMedio: avg(custoSonnet),
      tempoMedioMs: avgInt(tempoSonnet),
    },
    hibrido: {
      modo: 'hibrido',
      n: notasHibrido.length,
      mediaPorCriterio: mediaH,
      mediaGeral: mediaGeralDe(mediaH),
      custoMedio: avg(custoHibrido),
      tempoMedioMs: avgInt(tempoHibrido),
    },
    criterioAceiteOk,
    mensagemAceite,
    criteriosAbaixo,
  }
}
