/**
 * Prepara anexos PDF/DOCX para a IA: texto primeiro; visão só se escaneado.
 * Remove cabeçalhos repetidos / páginas em branco; prioriza páginas INSS.
 */

import { extrairConteudoArquivo } from '@/lib/anexos/extrair-conteudo'
import { kindDeArquivo } from '@/lib/anexos/types'

const KEYWORDS_INSS = [
  'nb',
  'nit',
  'benefício',
  'beneficio',
  'espécie',
  'especie',
  'indeferimento',
  'indeferido',
  'dib',
  'dcb',
  'der',
  'carência',
  'carencia',
  'salário',
  'salario',
  'contribui',
  'segurado',
  'inss',
  'requerimento',
  'decisão',
  'decisao',
]

export type AnexoPreparado = {
  texto: string
  precisaVisao: boolean
  paginasEstimadas: number
  chars: number
  kind: string
  nomeArquivo: string
  paginasUsadas?: number
}

function estimarPaginas(texto: string, numPagesHint?: number): number {
  if (numPagesHint && numPagesHint > 0) return numPagesHint
  const porFf = texto.split(/\f/).filter((p) => p.trim()).length
  if (porFf > 1) return porFf
  return Math.max(1, Math.ceil(texto.length / 1800))
}

/** Remove linhas que se repetem em muitas páginas (cabeçalho/rodapé). */
export function limparCabecalhosRepetidos(texto: string): string {
  const paginas = texto.includes('\f') ? texto.split(/\f/) : texto.split(/\n{3,}/)
  if (paginas.length < 3) {
    return texto
      .split(/\n/)
      .filter((l) => l.trim().length > 0)
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  }

  const contagem = new Map<string, number>()
  for (const p of paginas) {
    const unicas = new Set(
      p
        .split(/\n/)
        .map((l) => l.trim())
        .filter((l) => l.length >= 8 && l.length <= 120),
    )
    for (const l of unicas) {
      contagem.set(l, (contagem.get(l) || 0) + 1)
    }
  }
  const limiar = Math.max(2, Math.floor(paginas.length * 0.5))
  const repetidas = new Set(
    [...contagem.entries()].filter(([, n]) => n >= limiar).map(([l]) => l),
  )

  return paginas
    .map((p) =>
      p
        .split(/\n/)
        .filter((l) => {
          const t = l.trim()
          if (!t) return false
          return !repetidas.has(t)
        })
        .join('\n')
        .trim(),
    )
    .filter(Boolean)
    .join('\n\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** Mantém páginas com palavras-chave INSS; fallback = início + fim. */
export function priorizarPaginasInss(texto: string, maxChars = 18000): string {
  const paginas = texto.includes('\f')
    ? texto.split(/\f/).map((p) => p.trim()).filter(Boolean)
    : texto.split(/\n{3,}/).map((p) => p.trim()).filter(Boolean)

  if (paginas.length <= 2 || texto.length <= maxChars) {
    return texto.slice(0, maxChars)
  }

  const scored = paginas.map((p, i) => {
    const lower = p.toLowerCase()
    const hits = KEYWORDS_INSS.reduce((acc, k) => acc + (lower.includes(k) ? 1 : 0), 0)
    return { i, p, hits }
  })
  const relevantes = scored
    .filter((s) => s.hits > 0)
    .sort((a, b) => b.hits - a.hits || a.i - b.i)

  const escolhidas: string[] = []
  let chars = 0
  for (const s of relevantes) {
    if (chars >= maxChars) break
    escolhidas.push(s.p)
    chars += s.p.length
  }
  if (!escolhidas.length) {
    return (paginas.slice(0, 2).join('\n\n') + '\n\n' + paginas.slice(-1).join('\n\n')).slice(
      0,
      maxChars,
    )
  }
  return escolhidas.join('\n\n').slice(0, maxChars)
}

export function detectarEscaneado(texto: string, paginas: number): boolean {
  const t = texto.replace(/\s+/g, ' ').trim()
  if (t.length < 100) return true
  const media = t.length / Math.max(1, paginas)
  return media < 40
}

/** Alias usado pelas rotas de análise de anexo. */
export async function prepararArquivoParaIa(
  file: File | { name: string; type?: string; arrayBuffer: () => Promise<ArrayBuffer> },
): Promise<AnexoPreparado> {
  const kind = kindDeArquivo({
    name: file.name,
    type: 'type' in file ? file.type : undefined,
  })

  if (kind === 'image') {
    return {
      texto: '',
      precisaVisao: true,
      paginasEstimadas: 1,
      paginasUsadas: 1,
      chars: 0,
      kind,
      nomeArquivo: file.name,
    }
  }

  let textoBruto = ''
  let numPages: number | undefined

  if (kind === 'pdf') {
    const buf = Buffer.from(await file.arrayBuffer())
    const pdfParse = (await import('pdf-parse')).default
    const parsed = await pdfParse(buf)
    textoBruto = String(parsed?.text || '')
    numPages = Number(parsed?.numpages) || undefined
  } else {
    const extraido = await extrairConteudoArquivo(file)
    textoBruto = extraido.texto
  }

  const paginasEstimadas = estimarPaginas(textoBruto, numPages)
  const precisaVisao = kind === 'pdf' && detectarEscaneado(textoBruto, paginasEstimadas)

  if (precisaVisao) {
    return {
      texto: textoBruto.slice(0, 2000),
      precisaVisao: true,
      paginasEstimadas,
      paginasUsadas: paginasEstimadas,
      chars: textoBruto.length,
      kind,
      nomeArquivo: file.name,
    }
  }

  const limpo = limparCabecalhosRepetidos(textoBruto)
  const texto = priorizarPaginasInss(limpo, 18000)

  return {
    texto,
    precisaVisao: false,
    paginasEstimadas,
    paginasUsadas: estimarPaginas(texto),
    chars: texto.length,
    kind,
    nomeArquivo: file.name,
  }
}

export async function prepararAnexoParaIa(
  file: File | { name: string; type?: string; arrayBuffer: () => Promise<ArrayBuffer> },
): Promise<AnexoPreparado> {
  return prepararArquivoParaIa(file)
}

/** Prepara PDF a partir de buffer (rota extrair-documento-pdf). */
export async function prepararPdfBufferParaIa(
  buf: Buffer,
  nomeArquivo = 'documento.pdf',
): Promise<AnexoPreparado> {
  const pdfParse = (await import('pdf-parse')).default
  const parsed = await pdfParse(buf)
  const textoBruto = String(parsed?.text || '')
  const numPages = Number(parsed?.numpages) || undefined
  const paginasEstimadas = estimarPaginas(textoBruto, numPages)
  const precisaVisao = detectarEscaneado(textoBruto, paginasEstimadas)

  if (precisaVisao) {
    return {
      texto: textoBruto.slice(0, 2000),
      precisaVisao: true,
      paginasEstimadas,
      paginasUsadas: paginasEstimadas,
      chars: textoBruto.length,
      kind: 'pdf',
      nomeArquivo,
    }
  }

  const limpo = limparCabecalhosRepetidos(textoBruto)
  const texto = priorizarPaginasInss(limpo, 18000)
  return {
    texto,
    precisaVisao: false,
    paginasEstimadas,
    paginasUsadas: estimarPaginas(texto),
    chars: texto.length,
    kind: 'pdf',
    nomeArquivo,
  }
}
