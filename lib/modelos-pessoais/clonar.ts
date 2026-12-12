/**
 * Clonagem de modelo pessoal:
 * - DOCX: mantém o arquivo original; troca só literais variáveis por {{marcadores}}.
 * - PDF: avisa fidelidade limitada; gera preview textual + template DOCX no padrão do escritório.
 * - PDF escaneado: pouca texto → flag pdfEscaneado (OCR/visão na rota de clonagem).
 */

import {
  AlignmentType,
  Document,
  Header,
  Packer,
  Paragraph,
  TextRun,
} from 'docx'
import type { OrigemArquivoModelo, ResultadoClonagem, VariavelModeloPessoal } from './tipos'
import { tokenVariavelPessoal } from './tipos'
import {
  extrairTextoDocx,
  previewComMarcadores,
  substituirLiteraisNoDocx,
} from './docx-texto'
import { detectarVariaveisComIa } from './detectar-variaveis'
import {
  aplicarMarcadoresNoTexto,
  canonizarCamposAutomaticos,
} from './campos-automaticos'
import { detectarEscaneado } from '@/lib/anexos/preparar-para-ia'

export async function extrairTextoArquivo(
  buffer: Buffer,
  nomeArquivo: string,
  mime?: string | null,
): Promise<{ texto: string; isPdf: boolean; isDocx: boolean; numPages: number }> {
  const name = (nomeArquivo || '').toLowerCase()
  const type = (mime || '').toLowerCase()
  const isPdf = type.includes('pdf') || name.endsWith('.pdf')
  const isDocx =
    name.endsWith('.docx') ||
    type.includes('wordprocessingml') ||
    type.includes('officedocument.wordprocessingml')

  if (isPdf) {
    const pdfParse = (await import('pdf-parse')).default
    const parsed = await pdfParse(buffer)
    return {
      texto: String(parsed?.text || '').trim(),
      isPdf: true,
      isDocx: false,
      numPages: Number(parsed?.numpages) || 1,
    }
  }

  if (isDocx) {
    return { texto: extrairTextoDocx(buffer), isPdf: false, isDocx: true, numPages: 1 }
  }

  try {
    return { texto: extrairTextoDocx(buffer), isPdf: false, isDocx: true, numPages: 1 }
  } catch {
    return {
      texto: buffer
        .toString('utf8')
        .replace(/[^\x09\x0A\x0D\x20-\x7E\u00C0-\u024F]/g, ' ')
        .slice(0, 40000),
      isPdf: false,
      isDocx: false,
      numPages: 1,
    }
  }
}

function paragrafo(texto: string, opts?: { bold?: boolean; size?: number; center?: boolean }) {
  return new Paragraph({
    alignment: opts?.center ? AlignmentType.CENTER : AlignmentType.JUSTIFIED,
    spacing: { after: 120, line: 360 },
    children: [
      new TextRun({
        text: texto,
        font: 'Times New Roman',
        size: opts?.size ?? 24,
        bold: opts?.bold,
      }),
    ],
  })
}

/** Monta DOCX novo no padrão do escritório (cabeçalho + corpo + assinatura). */
export async function docxPadraoEscritorio(opts: {
  textoComMarcadores: string
  escritorioNome?: string | null
  advogadoNome?: string | null
  oab?: string | null
}): Promise<Buffer> {
  const linhas = opts.textoComMarcadores
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 400)

  const cabeca: Paragraph[] = []
  if (opts.escritorioNome) {
    cabeca.push(paragrafo(opts.escritorioNome, { bold: true, size: 26, center: true }))
  }
  if (opts.advogadoNome) {
    const oab = opts.oab ? ` — OAB ${opts.oab}` : ''
    cabeca.push(paragrafo(`${opts.advogadoNome}${oab}`, { size: 20, center: true }))
  }
  if (cabeca.length) cabeca.push(paragrafo(''))

  const corpo = linhas.length
    ? linhas.map((l) => paragrafo(l))
    : [paragrafo('')]

  const assinatura: Paragraph[] = [
    paragrafo(''),
    paragrafo('_______________________________', { center: true }),
    paragrafo(opts.advogadoNome || '{{advogado_nome}}', { center: true, bold: true }),
    paragrafo(opts.oab ? `OAB ${opts.oab}` : '{{advogado_oab}}', { center: true, size: 20 }),
  ]

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1134, right: 1134, bottom: 1134, left: 1134 },
          },
        },
        headers: opts.escritorioNome
          ? {
              default: new Header({
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [
                      new TextRun({
                        text: opts.escritorioNome,
                        font: 'Times New Roman',
                        size: 18,
                        italics: true,
                      }),
                    ],
                  }),
                ],
              }),
            }
          : undefined,
        children: [...cabeca, ...corpo, ...assinatura],
      },
    ],
  })

  return Buffer.from(await Packer.toBuffer(doc))
}

export function paresDeVariaveis(
  vars: VariavelModeloPessoal[],
): Array<{ de: string; para: string }> {
  return vars
    .filter((v) => v.variavel !== false)
    .filter((v) => (v.valor_exemplo || '').trim().length >= 2)
    .map((v) => ({
      de: String(v.valor_exemplo).trim(),
      para: tokenVariavelPessoal(v.chave),
    }))
}

/**
 * Clona o arquivo: detecta variáveis (ou usa as confirmadas) e produz template + previews.
 */
export async function clonarModeloArquivo(opts: {
  buffer: Buffer
  nomeArquivo: string
  mime?: string | null
  /** Se o advogado já confirmou/renomeou variáveis, usa esta lista. */
  variaveisConfirmadas?: VariavelModeloPessoal[] | null
  /** Texto já obtido por OCR/visão (PDF escaneado). */
  textoOcr?: string | null
  escritorioNome?: string | null
  advogadoNome?: string | null
  oab?: string | null
}): Promise<ResultadoClonagem> {
  const extraido = await extrairTextoArquivo(opts.buffer, opts.nomeArquivo, opts.mime)
  let { texto, isPdf, isDocx, numPages } = extraido

  const escaneado = isPdf && detectarEscaneado(texto, numPages)
  if (opts.textoOcr && opts.textoOcr.trim().length > texto.trim().length) {
    texto = opts.textoOcr.trim()
  }

  const variaveisBrutas =
    opts.variaveisConfirmadas?.length
      ? opts.variaveisConfirmadas
      : await detectarVariaveisComIa(texto)

  const variaveis = canonizarCamposAutomaticos(
    variaveisBrutas.map((v) => ({
      ...v,
      variavel: v.variavel !== false,
    })),
  )

  const pares = paresDeVariaveis(variaveis)
  const previewOriginal = texto.slice(0, 50000)
  // Preferir tokens curtos LGPD ({{nome}}, {{cpf}}, …) no preview
  const previewClone = aplicarMarcadoresNoTexto(
    previewComMarcadores(previewOriginal, pares),
    variaveis,
  )

  if (isDocx) {
    const templateBuffer = substituirLiteraisNoDocx(opts.buffer, pares)
    return {
      previewOriginal,
      previewClone,
      templateBuffer,
      variaveis,
      avisoPdf: false,
      pdfEscaneado: false,
      origemArquivo: 'docx',
      mimeTemplate:
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    }
  }

  const templateBuffer = await docxPadraoEscritorio({
    textoComMarcadores: previewClone,
    escritorioNome: opts.escritorioNome,
    advogadoNome: opts.advogadoNome,
    oab: opts.oab,
  })

  const origemArquivo: OrigemArquivoModelo = escaneado || Boolean(opts.textoOcr)
    ? 'pdf_escaneado'
    : isPdf
      ? 'pdf'
      : 'outro'

  return {
    previewOriginal,
    previewClone,
    templateBuffer,
    variaveis,
    // Neste ramo nunca é DOCX fiel — sempre PDF/outro aproximado
    avisoPdf: true,
    pdfEscaneado: escaneado || Boolean(opts.textoOcr && isPdf),
    origemArquivo,
    mimeTemplate:
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  }
}

export { AVISO_PDF_FIDELIDADE, AVISO_PDF_ESCANEADO } from './client'
