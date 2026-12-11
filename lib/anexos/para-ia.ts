/**
 * Prepara anexos para envio à IA: texto embutido (pdf-parse/mammoth) preferencial;
 * visão só para PDF escaneado/imagem; PDFs longos do INSS → páginas relevantes.
 */

import { extrairConteudoArquivo } from '@/lib/anexos/extrair-conteudo'
import { kindDeArquivo } from '@/lib/anexos/types'

const CAMPOS_INSS_RE = new RegExp(
  [
    'NB',
    'NIT',
    'CPF',
    'requerimento',
    'indeferimento',
    'benefício',
    'beneficio',
    'DER',
    'DIB',
    'DCB',
    'salário[- ]?maternidade',
    'segurada\\s+especial',
    'rural',
    'parto',
    'nascimento',
    'comunicado',
    'decisão',
    'decisao',
  ].join('|'),
  'i',
)

export type AnexoParaIa =
  | { modo: 'texto'; texto: string; nomeArquivo: string; paginasUsadas?: number[] }
  | {
      modo: 'visao'
      base64: string
      mediaType: 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp' | 'application/pdf'
      nomeArquivo: string
      motivo: 'escaneado' | 'imagem'
    }

function textoUtil(t: string): boolean {
  const limpo = t.replace(/\s+/g, ' ').trim()
  if (limpo.length < 80) return false
  // Muitos PDFs escaneados retornam quase só whitespace / lixo
  const letras = (limpo.match(/[A-Za-zÀ-ÿ]/g) || []).length
  return letras / limpo.length > 0.35
}

/** Extrai texto por página (quando pdf-parse expõe); filtra páginas relevantes. */
export async function extrairPdfPaginasRelevantes(
  buf: Buffer,
  maxPaginas = 12,
): Promise<{ texto: string; paginas: number[]; totalPaginas: number }> {
  const pdfParse = (await import('pdf-parse')).default
  const paginasComTexto: { n: number; text: string }[] = []

  await pdfParse(buf, {
    pagerender: async (pageData: { getTextContent: () => Promise<{ items: { str?: string }[] }> }) => {
      const content = await pageData.getTextContent()
      const text = content.items.map((i) => i.str || '').join(' ')
      paginasComTexto.push({ n: paginasComTexto.length + 1, text })
      return text
    },
  })

  const total = paginasComTexto.length || 1
  if (!paginasComTexto.length) {
    const parsed = await pdfParse(buf)
    return {
      texto: String(parsed?.text || '').slice(0, 80_000),
      paginas: [1],
      totalPaginas: parsed?.numpages || 1,
    }
  }

  const relevantes = paginasComTexto
    .map((p) => ({
      ...p,
      score:
        (CAMPOS_INSS_RE.test(p.text) ? 10 : 0) +
        Math.min(5, Math.floor(p.text.trim().length / 400)),
    }))
    .filter((p) => p.text.trim().length > 40)
    .sort((a, b) => b.score - a.score)

  // Sempre inclui 1ª página (capa/qualificação) + top relevantes
  const escolhidas = new Set<number>([1])
  for (const p of relevantes) {
    if (escolhidas.size >= maxPaginas) break
    escolhidas.add(p.n)
  }
  // Se poucas relevantes, pega as primeiras N
  if (escolhidas.size < 3) {
    for (const p of paginasComTexto.slice(0, maxPaginas)) escolhidas.add(p.n)
  }

  const ordenadas = [...escolhidas].sort((a, b) => a - b)
  const texto = ordenadas
    .map((n) => {
      const p = paginasComTexto.find((x) => x.n === n)
      return p ? `--- Página ${n} ---\n${p.text}` : ''
    })
    .filter(Boolean)
    .join('\n\n')
    .slice(0, 80_000)

  return { texto, paginas: ordenadas, totalPaginas: total }
}

export async function prepararAnexoParaIa(
  file: File | { name: string; type?: string; arrayBuffer: () => Promise<ArrayBuffer> },
): Promise<AnexoParaIa> {
  const name = file.name
  const type = 'type' in file ? file.type : undefined
  const kind = kindDeArquivo({ name, type })
  const buf = Buffer.from(await file.arrayBuffer())

  if (kind === 'image') {
    const mediaType = (type && type.startsWith('image/')
      ? type
      : 'image/jpeg') as AnexoParaIa extends { modo: 'visao'; mediaType: infer M }
      ? M
      : never
    return {
      modo: 'visao',
      base64: buf.toString('base64'),
      mediaType: mediaType || 'image/jpeg',
      nomeArquivo: name,
      motivo: 'imagem',
    }
  }

  if (kind === 'pdf') {
    const { texto, paginas, totalPaginas } = await extrairPdfPaginasRelevantes(buf)
    if (textoUtil(texto)) {
      return {
        modo: 'texto',
        texto:
          totalPaginas > 12
            ? `[PDF ${name}: ${totalPaginas} págs.; enviadas págs. ${paginas.join(', ')}]\n\n${texto}`
            : texto,
        nomeArquivo: name,
        paginasUsadas: paginas,
      }
    }
    // Escaneado — visão
    return {
      modo: 'visao',
      base64: buf.toString('base64'),
      mediaType: 'application/pdf',
      nomeArquivo: name,
      motivo: 'escaneado',
    }
  }

  const extraido = await extrairConteudoArquivo(file)
  return {
    modo: 'texto',
    texto: extraido.texto,
    nomeArquivo: name,
  }
}
