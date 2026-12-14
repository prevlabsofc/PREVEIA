/**
 * Detecção e normalização de citações jurídicas no texto.
 * Reconhece: Lei/Decreto (+ art./inciso/§), Súmula, Tema, IN/Portaria INSS,
 * enunciado, ADI, resolução, orientação, IRDR, medida provisória.
 */

import { chaveIdentificador } from './normalizar'

export type TipoBaseJuridica =
  | 'lei'
  | 'artigo'
  | 'sumula'
  | 'tema'
  | 'instrucao_normativa'
  | 'portaria'
  | 'valor'
  | 'decreto'
  | 'enunciado'
  | 'adi'
  | 'resolucao'
  | 'orientacao'
  | 'irdr'
  | 'medida_provisoria'

export type CitacaoEncontrada = {
  /** Trecho original no texto. */
  texto: string
  /** Índice no texto original. */
  index: number
  /** Comprimento do match. */
  length: number
  /** Tipo inferido para cadastro/comparação. */
  tipo: TipoBaseJuridica
  /** Identificador normalizado legível. */
  identificador: string
  /** Chave de comparação (lower, sem acento, ano expandido). */
  identificadorNorm: string
}

const TRIBUNAIS = 'STF|STJ|TNU|TST|TSE|TRF\\s?-?\\s?\\d|CRPS'

/**
 * Padrões com captura rica o bastante para montar identificador canônico.
 * Ordem: mais específicos primeiro.
 */
const PADROES: {
  tipo: TipoBaseJuridica
  regex: RegExp
  montar: (m: RegExpExecArray) => string
}[] = [
  // Súmula (Vinculante) N TRIBUNAL
  {
    tipo: 'sumula',
    regex: new RegExp(
      `\\bs[úu]mula(?:\\s+vinculante)?\\s+n?[º°o]?\\.?\\s*(\\d{1,4})(?:\\s+(?:do\\s+|da\\s+)?(${TRIBUNAIS}))?`,
      'gi',
    ),
    montar: (m) => {
      const vinculante = /vinculante/i.test(m[0]) ? 'Vinculante ' : ''
      const trib = (m[2] || '').replace(/\s+/g, '').toUpperCase()
      return trib
        ? `Súmula ${vinculante}${m[1]} ${trib}`
        : `Súmula ${vinculante}${m[1]}`.trim()
    },
  },
  // Tema N TRIBUNAL
  {
    tipo: 'tema',
    regex: new RegExp(
      `\\btema\\s+(?:repetitivo\\s+|de\\s+repercuss[ãa]o\\s+geral\\s+)?n?[º°o]?\\.?\\s*(\\d{1,4}(?:\\.\\d{3})?)(?:\\s+(?:do\\s+|da\\s+)?(${TRIBUNAIS}))?`,
      'gi',
    ),
    montar: (m) => {
      const trib = (m[2] || '').replace(/\s+/g, '').toUpperCase()
      const num = m[1].replace(/\./g, '')
      // Formata 1007 → 1.007 quando >= 1000
      const n = Number(num)
      const fmt =
        Number.isFinite(n) && n >= 1000
          ? n.toLocaleString('pt-BR')
          : m[1]
      return trib ? `Tema ${fmt} ${trib}` : `Tema ${fmt}`
    },
  },
  // IRDR
  {
    tipo: 'irdr',
    regex: new RegExp(
      `\\birdr\\s+n?[º°o]?\\.?\\s*(\\d{1,4}(?:\\.\\d{3})*)(?:\\s+(?:do\\s+|da\\s+)?(${TRIBUNAIS}))?`,
      'gi',
    ),
    montar: (m) => {
      const trib = (m[2] || '').replace(/\s+/g, '').toUpperCase()
      return trib ? `IRDR ${m[1]} ${trib}` : `IRDR ${m[1]}`
    },
  },
  // ADI
  {
    tipo: 'adi',
    regex:
      /\badi\s+n?[º°o]?\.?\s*(\d{1,4}(?:\.\d{3})*)(?:\s*(?:\/|-)\s*(\d{2,4}))?/gi,
    montar: (m) => {
      const ano = m[2] ? `/${expandAno(m[2])}` : ''
      return `ADI ${m[1]}${ano}`
    },
  },
  // Enunciado
  {
    tipo: 'enunciado',
    regex: new RegExp(
      `\\benunciado\\s+n?[º°o]?\\.?\\s*(\\d{1,4})(?:\\s+(?:do\\s+|da\\s+|da\\s+turma\\s+)?(${TRIBUNAIS}|FONAJET|FONAJUC))?`,
      'gi',
    ),
    montar: (m) => {
      const trib = (m[2] || '').replace(/\s+/g, '').toUpperCase()
      return trib ? `Enunciado ${m[1]} ${trib}` : `Enunciado ${m[1]}`
    },
  },
  // Medida Provisória
  {
    tipo: 'medida_provisoria',
    regex:
      /\bmedida\s+provis[óo]ria\s+n?[º°o]?\.?\s*(\d{1,4}(?:\.\d{3})*)(?:\s*[\/\-]\s*(\d{2,4}))?/gi,
    montar: (m) => {
      const ano = m[2] ? `/${expandAno(m[2])}` : ''
      return `Medida Provisória ${m[1]}${ano}`
    },
  },
  // Resolução
  {
    tipo: 'resolucao',
    regex:
      /\bresolu[çc][ãa]o\s+(?:n?[º°o]?\.?\s*)?(\d{1,4}(?:\.\d{3})*)(?:\s*[\/\-]\s*(\d{2,4}))?/gi,
    montar: (m) => {
      const ano = m[2] ? `/${expandAno(m[2])}` : ''
      return `Resolução ${m[1]}${ano}`
    },
  },
  // Orientação
  {
    tipo: 'orientacao',
    regex:
      /\borienta[çc][ãa]o\s+(?:normativa\s+)?n?[º°o]?\.?\s*(\d{1,4}(?:\.\d{3})*)(?:\s*[\/\-]\s*(\d{2,4}))?/gi,
    montar: (m) => {
      const ano = m[2] ? `/${expandAno(m[2])}` : ''
      return `Orientação ${m[1]}${ano}`
    },
  },
  // IN / Instrução Normativa INSS
  {
    tipo: 'instrucao_normativa',
    regex:
      /\b(?:instru[çc][ãa]o\s+normativa|IN)\s+(?:INSS[\/\s-]*)?n?[º°o]?\.?\s*(\d{1,4}(?:\.\d{3})*)(?:\s*[\/\-]\s*(\d{2,4}))?(?:\s+(?:do\s+|da\s+)?INSS)?/gi,
    montar: (m) => {
      const ano = m[2] ? `/${expandAno(m[2])}` : ''
      return `IN INSS ${m[1]}${ano}`
    },
  },
  // Portaria INSS
  {
    tipo: 'portaria',
    regex:
      /\bportaria\s+(?:INSS[\/\s-]*)?n?[º°o]?\.?\s*(\d{1,4}(?:\.\d{3})*)(?:\s*[\/\-]\s*(\d{2,4}))?(?:\s+(?:do\s+|da\s+)?INSS)?/gi,
    montar: (m) => {
      const ano = m[2] ? `/${expandAno(m[2])}` : ''
      return `Portaria INSS ${m[1]}${ano}`
    },
  },
  // Decreto (tipo próprio; Decreto-Lei permanece sob lei)
  {
    tipo: 'decreto',
    regex:
      /\bdecreto(?![-\s]lei)\s+n?[º°o]?\.?\s*\d{1,3}(?:\.\d{3})*(?:\s*\/\s*\d{2,4})?/gi,
    montar: (m) => {
      let s = m[0]
        .replace(/\s+/g, ' ')
        .replace(/n[º°o]\.?\s*/gi, '')
        .replace(/\bdecreto\b/i, 'Decreto')
        .trim()
      s = s.replace(/\/(\d{2})\b/g, (_x, yy: string) => `/${expandAno(yy)}`)
      return s
    },
  },
  // Lei / Decreto-Lei (+ art., inciso, parágrafo opcionais)
  {
    tipo: 'lei',
    regex:
      /\b((?:lei\s+complementar|lei|decreto[-\s]lei)\s+n?[º°o]?\.?\s*\d{1,3}(?:\.\d{3})*(?:\s*\/\s*\d{2,4})?)(?:\s*,?\s*(?:art(?:s?\.|igo)?\s*\d{1,4}[º°]?(?:\s*,?\s*(?:§|par[áa]grafo)\s*\d+[º°]?)?(?:\s*,?\s*(?:inciso\s+)?[IVXLC]{1,6})?)?)?/gi,
    montar: (m) => {
      let s = m[0]
        .replace(/\s+/g, ' ')
        .replace(/n[º°o]\.?\s*/gi, '')
        .replace(/\blei\b/i, 'Lei')
        .replace(/\bdecreto[-\s]lei\b/i, 'Decreto-Lei')
        .replace(/\blei\s+complementar\b/i, 'Lei Complementar')
        .replace(/\bartigo\s+/gi, 'art. ')
        .replace(/\barts?\.\s*/gi, 'art. ')
        .replace(/par[áa]grafo\s+/gi, '§ ')
        .replace(/inciso\s+/gi, '')
        .trim()
      s = s.replace(/\/(\d{2})\b/g, (_x, yy: string) => `/${expandAno(yy)}`)
      return s
    },
  },
]

function expandAno(yy: string): string {
  if (yy.length === 4) return yy
  const n = Number(yy)
  if (!Number.isFinite(n)) return yy
  return String(n >= 50 ? 1900 + n : 2000 + n)
}

function overlaps(aStart: number, aLen: number, bStart: number, bLen: number): boolean {
  const aEnd = aStart + aLen
  const bEnd = bStart + bLen
  return aStart < bEnd && bStart < aEnd
}

/**
 * Extrai citações reconhecíveis do texto e normaliza para comparar com a base.
 */
export function extrairCitacoes(texto: string): CitacaoEncontrada[] {
  if (!texto || texto.length < 4) return []

  const raw: CitacaoEncontrada[] = []

  for (const padrao of PADROES) {
    const re = new RegExp(padrao.regex.source, padrao.regex.flags)
    let match: RegExpExecArray | null
    while ((match = re.exec(texto)) !== null) {
      if (!match[0] || match[0].length === 0) {
        re.lastIndex++
        continue
      }
      const identificador = padrao.montar(match).replace(/\s+/g, ' ').trim()
      raw.push({
        texto: match[0].trim(),
        index: match.index,
        length: match[0].length,
        tipo: padrao.tipo,
        identificador,
        identificadorNorm: chaveIdentificador(identificador),
      })
    }
  }

  // Remove overlaps: preferir match mais longo / mais específico.
  raw.sort((a, b) => a.index - b.index || b.length - a.length)
  const out: CitacaoEncontrada[] = []
  for (const c of raw) {
    if (out.some((x) => overlaps(x.index, x.length, c.index, c.length))) continue
    out.push(c)
  }
  return out.sort((a, b) => a.index - b.index)
}

/** Alias público pedido no prompt. */
export function reconhecerCitacoesNoTexto(texto: string): CitacaoEncontrada[] {
  return extrairCitacoes(texto)
}
