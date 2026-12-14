/**
 * Parse e normalização da carga CSV da base jurídica (Marple).
 * Cabeçalhos por sinônimo (sem acento, minúsculas). Não grava — só prepara.
 */

import { chaveIdentificador } from './normalizar'
import {
  STATUS_BASE_JURIDICA,
  TIPOS_BASE_JURIDICA,
  type StatusBaseJuridica,
  type TipoBaseJuridica,
} from './types'

/** Colunas canônicas reconhecidas (itens + valor/unidade para parâmetros). */
export const COLUNAS_CANONICAS = [
  'beneficio',
  'tipo',
  'identificador',
  'ementa',
  'fonte_url',
  'vigencia_inicio',
  'vigencia_fim',
  'status',
  'observacoes',
  'revisado_em',
  'valor',
  'unidade',
  'aplicacao_tipo',
  'data_referencia',
  'aplicar_de',
  'aplicar_ate',
  'filiado_de',
  'filiado_ate',
  'ano_requisitos',
  'condicao_alternativa',
  'aplicar_quando',
  'nao_aplicar',
  'autorizacao_citacao',
  'vigencia_vazia_motivo',
  'resultado_auditoria',
] as const

export type ColunaCanonica = (typeof COLUNAS_CANONICAS)[number]

/** Sinônimos → coluna canônica (chave já sem acento / minúscula). */
const SINONIMOS: Record<string, ColunaCanonica> = {
  beneficio: 'beneficio',
  tipo: 'tipo',
  identificador: 'identificador',
  ementa: 'ementa',
  'ementa / texto curto': 'ementa',
  'ementa/texto curto': 'ementa',
  'texto curto': 'ementa',
  fonte_url: 'fonte_url',
  'fonte oficial': 'fonte_url',
  fonte: 'fonte_url',
  vigencia_inicio: 'vigencia_inicio',
  'vigencia inicio': 'vigencia_inicio',
  'vigencia início': 'vigencia_inicio',
  vigencia_fim: 'vigencia_fim',
  'vigencia fim': 'vigencia_fim',
  'vigência início': 'vigencia_inicio',
  'vigência fim': 'vigencia_fim',
  status: 'status',
  observacoes: 'observacoes',
  observações: 'observacoes',
  revisado_em: 'revisado_em',
  'revisado em': 'revisado_em',
  valor: 'valor',
  unidade: 'unidade',
  aplicacao_tipo: 'aplicacao_tipo',
  data_referencia: 'data_referencia',
  data_do_caso_a_conferir: 'data_referencia',
  'data do caso a conferir': 'data_referencia',
  aplicar_de: 'aplicar_de',
  aplicar_ate: 'aplicar_ate',
  filiado_de: 'filiado_de',
  filiado_ate: 'filiado_ate',
  ano_requisitos: 'ano_requisitos',
  condicao_alternativa: 'condicao_alternativa',
  aplicar_quando: 'aplicar_quando',
  nao_aplicar: 'nao_aplicar',
  autorizacao_citacao: 'autorizacao_citacao',
  vigencia_vazia_motivo: 'vigencia_vazia_motivo',
  resultado_auditoria: 'resultado_auditoria',
}

function semAcento(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '')
}

export function normalizarCabecalho(raw: string): string {
  return semAcento(String(raw || '').trim().toLowerCase()).replace(/\s+/g, ' ')
}

export function mapearCabecalho(raw: string): ColunaCanonica | null {
  const n = normalizarCabecalho(raw)
  if (!n) return null
  // Tenta com e sem acento no mapa (chaves do mapa já sem acento na maioria).
  const direto = SINONIMOS[n] || SINONIMOS[String(raw || '').trim().toLowerCase()]
  if (direto) return direto
  // Fallback: remove espaços extras em torno de /
  const compact = n.replace(/\s*\/\s*/g, ' / ')
  return SINONIMOS[compact] || null
}

export function splitCsvLine(line: string): string[] {
  const out: string[] = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
      continue
    }
    if (ch === ',' && !inQuotes) {
      out.push(cur)
      cur = ''
      continue
    }
    cur += ch
  }
  out.push(cur)
  return out
}

export type CsvParseResult = {
  headersOriginais: string[]
  headersCanonicos: (ColunaCanonica | null)[]
  colunasDescartadas: string[]
  rows: Record<ColunaCanonica, string>[]
}

export function parseCsvCarga(text: string): CsvParseResult {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0)
  if (lines.length < 2) {
    return {
      headersOriginais: [],
      headersCanonicos: [],
      colunasDescartadas: [],
      rows: [],
    }
  }

  const headersOriginais = splitCsvLine(lines[0]).map((h) => h.trim())
  const headersCanonicos = headersOriginais.map(mapearCabecalho)
  const colunasDescartadas = headersOriginais.filter((_, i) => headersCanonicos[i] == null)

  const rows: Record<ColunaCanonica, string>[] = []
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i])
    const row = {} as Record<ColunaCanonica, string>
    for (const c of COLUNAS_CANONICAS) row[c] = ''
    headersCanonicos.forEach((canon, idx) => {
      if (!canon) return
      row[canon] = (cols[idx] || '').trim()
    })
    rows.push(row)
  }

  return { headersOriginais, headersCanonicos, colunasDescartadas, rows }
}

function emptyToNull(v: string | undefined | null): string | null {
  const s = String(v || '').trim()
  return s ? s : null
}

function parseAno(v: string | undefined | null): number | null {
  const s = String(v || '').trim()
  if (!s) return null
  const n = Number(s)
  return Number.isInteger(n) ? n : null
}

function parseValorNumerico(v: string | undefined | null): number | null {
  const s = String(v || '').trim()
  if (!s) return null
  const n = Number(s.replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

export type PayloadItemImport = {
  tipo: TipoBaseJuridica
  identificador: string
  identificador_norm: string
  ementa: string | null
  fonte_url: string | null
  vigencia_inicio: string | null
  vigencia_fim: string | null
  status: StatusBaseJuridica
  observacoes: string | null
  revisado_em: string | null
  beneficio: string | null
  aplicacao_tipo: string | null
  data_referencia: string | null
  aplicar_de: string | null
  aplicar_ate: string | null
  filiado_de: string | null
  filiado_ate: string | null
  ano_requisitos: number | null
  condicao_alternativa: string | null
  aplicar_quando: string | null
  nao_aplicar: string | null
  autorizacao_citacao: string | null
  vigencia_vazia_motivo: string | null
  resultado_auditoria: string | null
}

export type PayloadParametroImport = {
  chave: string
  beneficio: string | null
  valor_numerico: number
  unidade: string | null
  vigencia_inicio: string | null
  vigencia_fim: string | null
  filiado_de: string | null
  filiado_ate: string | null
  ano_requisitos: number | null
  vigencia_vazia_motivo: string | null
  status: StatusBaseJuridica
}

export type LinhaRelatorio =
  | {
      linha: number
      resultado: 'importada'
      identificador: string
      tipo: string
      status: string
    }
  | {
      linha: number
      resultado: 'recusada'
      identificador: string
      motivo: string
      tipo?: string
    }

export type PrepararLinhaOk = {
  ok: true
  linha: number
  payload: PayloadItemImport
  parametro: PayloadParametroImport | null
  statusOriginal: string
}

export type PrepararLinhaFail = {
  ok: false
  linha: number
  identificador: string
  tipo: string
  motivo: string
  recusadaPorTipo: boolean
}

export function prepararLinha(
  row: Record<ColunaCanonica, string>,
  linha: number,
): PrepararLinhaOk | PrepararLinhaFail {
  const tipoRaw = String(row.tipo || '').trim()
  const identificador = String(row.identificador || '').trim()

  if (!(TIPOS_BASE_JURIDICA as string[]).includes(tipoRaw)) {
    return {
      ok: false,
      linha,
      identificador,
      tipo: tipoRaw,
      motivo: `tipo inválido: ${tipoRaw || '(vazio)'}`,
      recusadaPorTipo: true,
    }
  }
  if (!identificador) {
    return {
      ok: false,
      linha,
      identificador: '',
      tipo: tipoRaw,
      motivo: 'identificador vazio',
      recusadaPorTipo: false,
    }
  }

  const tipo = tipoRaw as TipoBaseJuridica
  let status = String(row.status || 'rascunho').trim() || 'rascunho'
  const statusOriginal = status
  if (!(STATUS_BASE_JURIDICA as string[]).includes(status)) {
    status = 'rascunho'
  }
  // Importação em massa nunca sobe direto para vigente sem revisão humana.
  if (status === 'vigente') status = 'rascunho'

  const payload: PayloadItemImport = {
    tipo,
    identificador,
    identificador_norm: chaveIdentificador(identificador),
    ementa: emptyToNull(row.ementa),
    fonte_url: emptyToNull(row.fonte_url),
    vigencia_inicio: emptyToNull(row.vigencia_inicio),
    vigencia_fim: emptyToNull(row.vigencia_fim),
    status: status as StatusBaseJuridica,
    observacoes:
      emptyToNull(row.observacoes) ||
      (status === 'rascunho' ? 'rascunho — revisar (import CSV)' : null),
    revisado_em: emptyToNull(row.revisado_em),
    beneficio: emptyToNull(row.beneficio),
    aplicacao_tipo: emptyToNull(row.aplicacao_tipo),
    data_referencia: emptyToNull(row.data_referencia),
    aplicar_de: emptyToNull(row.aplicar_de),
    aplicar_ate: emptyToNull(row.aplicar_ate),
    filiado_de: emptyToNull(row.filiado_de),
    filiado_ate: emptyToNull(row.filiado_ate),
    ano_requisitos: parseAno(row.ano_requisitos),
    condicao_alternativa: emptyToNull(row.condicao_alternativa),
    aplicar_quando: emptyToNull(row.aplicar_quando),
    nao_aplicar: emptyToNull(row.nao_aplicar),
    autorizacao_citacao: emptyToNull(row.autorizacao_citacao),
    vigencia_vazia_motivo: emptyToNull(row.vigencia_vazia_motivo),
    resultado_auditoria: emptyToNull(row.resultado_auditoria),
  }

  const valorNum = parseValorNumerico(row.valor)
  let parametro: PayloadParametroImport | null = null
  if (valorNum != null) {
    const idLower = identificador.trim().toLowerCase().replace(/\s+/g, '_')
    const chave =
      idLower.startsWith('valor.') || idLower.startsWith('regra.')
        ? idLower
        : chaveIdentificador(identificador) || idLower
    parametro = {
      chave,
      beneficio: payload.beneficio,
      valor_numerico: valorNum,
      unidade: emptyToNull(row.unidade),
      vigencia_inicio: payload.vigencia_inicio,
      vigencia_fim: payload.vigencia_fim,
      filiado_de: payload.filiado_de,
      filiado_ate: payload.filiado_ate,
      ano_requisitos: payload.ano_requisitos,
      vigencia_vazia_motivo: payload.vigencia_vazia_motivo,
      status: payload.status,
    }
  }

  return { ok: true, linha, payload, parametro, statusOriginal }
}

export type RelatorioImportacao = {
  linhasLidas: number
  importadas: number
  recusadas: number
  recusadasPorTipo: number
  colunasDescartadas: string[]
  porTipo: Record<string, number>
  porStatus: Record<string, number>
  linhas: LinhaRelatorio[]
  simular: boolean
  aviso: string
}

export function simularImportacao(csvText: string): RelatorioImportacao {
  const parsed = parseCsvCarga(csvText)
  const porTipo: Record<string, number> = {}
  const porStatus: Record<string, number> = {}
  const linhas: LinhaRelatorio[] = []
  let importadas = 0
  let recusadas = 0
  let recusadasPorTipo = 0

  parsed.rows.forEach((row, idx) => {
    const prep = prepararLinha(row, idx + 2)
    if (!prep.ok) {
      recusadas++
      if (prep.recusadaPorTipo) recusadasPorTipo++
      linhas.push({
        linha: prep.linha,
        resultado: 'recusada',
        identificador: prep.identificador,
        motivo: prep.motivo,
        tipo: prep.tipo,
      })
      return
    }
    importadas++
    porTipo[prep.payload.tipo] = (porTipo[prep.payload.tipo] || 0) + 1
    porStatus[prep.payload.status] = (porStatus[prep.payload.status] || 0) + 1
    linhas.push({
      linha: prep.linha,
      resultado: 'importada',
      identificador: prep.payload.identificador,
      tipo: prep.payload.tipo,
      status: prep.payload.status,
    })
  })

  return {
    linhasLidas: parsed.rows.length,
    importadas,
    recusadas,
    recusadasPorTipo,
    colunasDescartadas: parsed.colunasDescartadas,
    porTipo,
    porStatus,
    linhas,
    simular: true,
    aviso:
      'Simulação — nada foi gravado. Itens entrariam como rascunho; vigente só após revisão manual.',
  }
}
