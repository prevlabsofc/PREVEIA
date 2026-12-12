/**
 * Parser determinístico de texto de CNIS (sem IA).
 * Haiku só entra como apoio para trechos que o código não resolve bem.
 */

import {
  INDICADORES_CNIS_CONHECIDOS,
  type CnisExtracaoResultado,
  type CnisIndicadorExtraido,
  type CnisRemuneracaoExtraida,
  type CnisVinculoExtraido,
} from './tipos'

const RE_DATA_BR = /(\d{2})\/(\d{2})\/(\d{4})/g
const RE_COMPETENCIA = /\b(\d{2})\/(\d{4})\b/g
const RE_VALOR = /(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2})/g
const RE_NIT = /\bNIT[:\s]*(\d{3}\.?\d{5}\.?\d{2}[-.]?\d)/i
const RE_CPF = /\bCPF[:\s]*(\d{3}\.?\d{3}\.?\d{3}[-.]?\d{2})/i
const RE_NOME = /(?:Nome|Segurado)[:\s]+([A-ZÁÉÍÓÚÂÊÔÃÕÇ][A-Za-zÁÉÍÓÚÂÊÔÃÕÇáéíóúâêôãõç\s.'-]{4,80})/

const RE_INDICADOR = new RegExp(
  `\\b(${Object.keys(INDICADORES_CNIS_CONHECIDOS)
    .map((k) => k.replace(/[.*/]/g, '\\$&'))
    .join('|')})\\b`,
  'gi',
)

function brParaIso(d: string, m: string, a: string): string {
  return `${a}-${m}-${d}`
}

function parseValorBr(raw: string): number | null {
  const n = Number(raw.replace(/\./g, '').replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

function competenciaParaIso(mm: string, aaaa: string): string {
  return `${aaaa}-${mm}`
}

/** Normaliza espaços e quebras para facilitar regex. */
export function normalizarTextoCnis(texto: string): string {
  return String(texto || '')
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function extrairMetadados(texto: string): {
  nit: string | null
  cpf: string | null
  nome: string | null
} {
  const nit = RE_NIT.exec(texto)?.[1]?.replace(/[^\d]/g, '') || null
  const cpf = RE_CPF.exec(texto)?.[1] || null
  const nome = RE_NOME.exec(texto)?.[1]?.trim() || null
  return { nit, cpf, nome }
}

/**
 * Detecta linhas de vínculo: "EMPREGADOR ... 01/01/2010 31/12/2015"
 * ou "EMPREGADOR 01/01/2010 a 31/12/2015" / "até a data".
 */
function extrairVinculos(texto: string): CnisVinculoExtraido[] {
  const linhas = texto.split('\n')
  const out: CnisVinculoExtraido[] = []
  const vistos = new Set<string>()

  const rePeriodo =
    /(.+?)\s+(\d{2}\/\d{2}\/\d{4})\s*(?:a|até|ate|-|–|—|\/)\s*(\d{2}\/\d{2}\/\d{4}|data\s+atual|em\s+aberto)?/i
  const reDuasDatas = /(\d{2}\/\d{2}\/\d{4})\s+(\d{2}\/\d{2}\/\d{4})/

  for (const raw of linhas) {
    const linha = raw.trim()
    if (linha.length < 12) continue
    if (/compet[eê]ncia|remunera|contribui|indicador|nit\b|cpf\b/i.test(linha) && !reDuasDatas.test(linha)) {
      continue
    }

    let empregador = ''
    let inicio: string | null = null
    let fim: string | null = null

    const mPeriodo = rePeriodo.exec(linha)
    if (mPeriodo) {
      empregador = limparEmpregador(mPeriodo[1])
      const [, d1, m1, a1] = mPeriodo[2].match(/(\d{2})\/(\d{2})\/(\d{4})/) || []
      if (d1) inicio = brParaIso(d1, m1, a1)
      const fimRaw = mPeriodo[3]
      if (fimRaw && /\d{2}\/\d{2}\/\d{4}/.test(fimRaw)) {
        const [, d2, m2, a2] = fimRaw.match(/(\d{2})\/(\d{2})\/(\d{4})/) || []
        if (d2) fim = brParaIso(d2, m2, a2)
      } else if (fimRaw && /data\s+atual|em\s+aberto/i.test(fimRaw)) {
        fim = null
      }
    } else {
      const datas: string[] = []
      let dm: RegExpExecArray | null
      const re = new RegExp(RE_DATA_BR.source, 'g')
      while ((dm = re.exec(linha)) !== null) {
        datas.push(brParaIso(dm[1], dm[2], dm[3]))
      }
      if (datas.length >= 1) {
        inicio = datas[0]
        fim = datas[1] || null
        empregador = limparEmpregador(linha.replace(RE_DATA_BR, ' ').replace(/\s+/g, ' '))
      }
    }

    if (!empregador || !inicio) continue
    if (empregador.length < 3) continue
    if (/^(seq|c[oó]digo|origem|in[ií]cio|fim|tipo)/i.test(empregador)) continue

    const key = `${empregador}|${inicio}|${fim || ''}`
    if (vistos.has(key)) continue
    vistos.add(key)

    const inds = extrairIndicadoresDaLinha(linha)
    out.push({
      empregador,
      inicio,
      fim,
      indicadores: inds.length ? inds : undefined,
      fonte: 'codigo',
    })
  }

  return out
}

function limparEmpregador(s: string): string {
  return s
    .replace(/^\d+\s*/, '')
    .replace(/\b(Empregador|Raz[aã]o Social|Empresa|V[ií]nculo)\b[:\s]*/gi, '')
    .replace(/[|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)
}

function extrairIndicadoresDaLinha(linha: string): string[] {
  const found: string[] = []
  const re = new RegExp(RE_INDICADOR.source, 'gi')
  let m: RegExpExecArray | null
  while ((m = re.exec(linha)) !== null) {
    const cod = m[1].toUpperCase()
    if (!found.includes(cod)) found.push(cod)
  }
  return found
}

function extrairRemuneracoes(texto: string): CnisRemuneracaoExtraida[] {
  const out: CnisRemuneracaoExtraida[] = []
  const vistos = new Set<string>()
  const linhas = texto.split('\n')

  for (const raw of linhas) {
    const linha = raw.trim()
    if (!linha) continue

    const comps: Array<{ mm: string; aaaa: string; idx: number }> = []
    let cm: RegExpExecArray | null
    const reC = new RegExp(RE_COMPETENCIA.source, 'g')
    while ((cm = reC.exec(linha)) !== null) {
      comps.push({ mm: cm[1], aaaa: cm[2], idx: cm.index })
    }
    if (!comps.length) continue

    const valores: Array<{ valor: number; idx: number }> = []
    let vm: RegExpExecArray | null
    const reV = new RegExp(RE_VALOR.source, 'g')
    while ((vm = reV.exec(linha)) !== null) {
      const valor = parseValorBr(vm[1])
      if (valor != null) valores.push({ valor, idx: vm.index })
    }

    for (let i = 0; i < comps.length; i++) {
      const c = comps[i]
      const competencia = competenciaParaIso(c.mm, c.aaaa)
      // Valor mais próximo à direita da competência
      let valor: number | null = null
      for (const v of valores) {
        if (v.idx >= c.idx) {
          valor = v.valor
          break
        }
      }
      if (valor == null && valores[i]) valor = valores[i].valor

      const key = `${competencia}|${valor ?? ''}`
      if (vistos.has(key)) continue
      vistos.add(key)

      const inds = extrairIndicadoresDaLinha(linha)
      out.push({
        competencia,
        valor,
        indicadores: inds.length ? inds : undefined,
        fonte: 'codigo',
      })
    }
  }

  // Ordena por competência
  out.sort((a, b) => a.competencia.localeCompare(b.competencia))
  return out
}

function extrairIndicadoresGlobais(
  texto: string,
  vinculos: CnisVinculoExtraido[],
  remuneracoes: CnisRemuneracaoExtraida[],
): CnisIndicadorExtraido[] {
  const mapa = new Map<string, CnisIndicadorExtraido>()

  const add = (codigo: string, extra?: Partial<CnisIndicadorExtraido>) => {
    const cod = codigo.toUpperCase()
    const key = `${cod}|${extra?.competencia || ''}|${extra?.empregador || ''}`
    if (mapa.has(key)) return
    mapa.set(key, {
      codigo: cod,
      descricao: INDICADORES_CNIS_CONHECIDOS[cod] || null,
      fonte: 'codigo',
      ...extra,
    })
  }

  for (const v of vinculos) {
    for (const c of v.indicadores || []) add(c, { empregador: v.empregador })
  }
  for (const r of remuneracoes) {
    for (const c of r.indicadores || []) add(c, { competencia: r.competencia })
  }

  // Varredura global no texto
  const linhas = texto.split('\n')
  for (const linha of linhas) {
    const inds = extrairIndicadoresDaLinha(linha)
    if (!inds.length) continue
    const comp = RE_COMPETENCIA.exec(linha)
    const competencia = comp ? competenciaParaIso(comp[1], comp[2]) : null
    for (const c of inds) {
      add(c, {
        competencia,
        contexto: linha.slice(0, 160),
      })
    }
  }

  return [...mapa.values()]
}

/**
 * Parseia texto do CNIS por código. Não chama IA.
 */
export function parsearTextoCnis(textoBruto: string): CnisExtracaoResultado {
  const texto = normalizarTextoCnis(textoBruto)
  const avisos: string[] = []

  if (!texto || texto.length < 40) {
    avisos.push('Texto do PDF muito curto — verifique se o CNIS não é escaneado sem OCR.')
    return {
      nit: null,
      cpf_segurado: null,
      nome_segurado: null,
      vinculos: [],
      remuneracoes: [],
      indicadores: [],
      usouHaiku: false,
      avisos,
    }
  }

  const meta = extrairMetadados(texto)
  const vinculos = extrairVinculos(texto)
  const remuneracoes = extrairRemuneracoes(texto)
  const indicadores = extrairIndicadoresGlobais(texto, vinculos, remuneracoes)

  if (!vinculos.length) {
    avisos.push('Nenhum vínculo detectado por código — será usado Haiku como apoio se disponível.')
  }
  if (!remuneracoes.length) {
    avisos.push('Nenhuma remuneração/competência detectada por código.')
  }

  return {
    nit: meta.nit,
    cpf_segurado: meta.cpf,
    nome_segurado: meta.nome,
    vinculos,
    remuneracoes,
    indicadores,
    usouHaiku: false,
    avisos,
  }
}

/** Trechos candidatos a Haiku quando o parser determinístico falhou parcialmente. */
export function trechosDificeisParaHaiku(
  texto: string,
  parcial: CnisExtracaoResultado,
): string[] {
  const norm = normalizarTextoCnis(texto)
  const trechos: string[] = []

  if (!parcial.vinculos.length) {
    // Bloco com datas BR
    const bloco = norm.match(/(?:v[ií]nculo|empregador|rela[cç][aã]o)[\s\S]{0,2500}/i)
    if (bloco) trechos.push(bloco[0].slice(0, 4000))
    else trechos.push(norm.slice(0, 4000))
  }

  if (!parcial.remuneracoes.length && /remunera|contribui|compet[eê]ncia/i.test(norm)) {
    const bloco = norm.match(/(?:remunera|contribui|compet[eê]ncia)[\s\S]{0,3000}/i)
    if (bloco) trechos.push(bloco[0].slice(0, 4000))
  }

  if (!parcial.indicadores.length && /PEXT|PREC|AVRC|IREC|PSEMP/i.test(norm)) {
    const bloco = norm.match(/(?:indicador|pend[eê]ncia|PEXT|PREC|AVRC)[\s\S]{0,2000}/i)
    if (bloco) trechos.push(bloco[0].slice(0, 3000))
  }

  // Dedup por prefixo
  const uniq: string[] = []
  for (const t of trechos) {
    if (!uniq.some((u) => u.slice(0, 80) === t.slice(0, 80))) uniq.push(t)
  }
  return uniq.slice(0, 3)
}
