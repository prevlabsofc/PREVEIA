/**
 * Clonagem de modelo pessoal:
 * - DOCX: mantém o arquivo original; troca só literais variáveis por {{marcadores}}.
 * - PDF: avisa fidelidade limitada; gera preview textual + template DOCX aproximado.
 */

import { Document, Packer, Paragraph, TextRun } from 'docx'
import type { ResultadoClonagem, VariavelModeloPessoal } from './tipos'
import { tokenVariavelPessoal } from './tipos'
import {
  extrairTextoDocx,
  previewComMarcadores,
  substituirLiteraisNoDocx,
} from './docx-texto'
import { detectarVariaveisComIa } from './detectar-variaveis'

export async function extrairTextoArquivo(
  buffer: Buffer,
  nomeArquivo: string,
  mime?: string | null,
): Promise<{ texto: string; isPdf: boolean; isDocx: boolean }> {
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
    return { texto: String(parsed?.text || '').trim(), isPdf: true, isDocx: false }
  }

  if (isDocx) {
    return { texto: extrairTextoDocx(buffer), isPdf: false, isDocx: true }
  }

  // Fallback: tenta como DOCX zip; senão latin1
  try {
    return { texto: extrairTextoDocx(buffer), isPdf: false, isDocx: true }
  } catch {
    return {
      texto: buffer.toString('utf8').replace(/[^\x09\x0A\x0D\x20-\x7E\u00C0-\u024F]/g, ' ').slice(0, 40000),
      isPdf: false,
      isDocx: false,
    }
  }
}

async function docxAproximadoDoTexto(textoComMarcadores: string): Promise<Buffer> {
  const paras = textoComMarcadores
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 400)
    .map(
      (linha) =>
        new Paragraph({
          children: [new TextRun({ text: linha, font: 'Times New Roman', size: 24 })],
          spacing: { after: 120, line: 360 },
        }),
    )

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1134, right: 1134, bottom: 1134, left: 1134 },
          },
        },
        children: paras.length
          ? paras
          : [new Paragraph({ children: [new TextRun('')] })],
      },
    ],
  })

  return Buffer.from(await Packer.toBuffer(doc))
}

export function paresDeVariaveis(
  vars: VariavelModeloPessoal[],
): Array<{ de: string; para: string }> {
  return vars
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
}): Promise<ResultadoClonagem> {
  const { texto, isPdf, isDocx } = await extrairTextoArquivo(
    opts.buffer,
    opts.nomeArquivo,
    opts.mime,
  )

  const variaveis =
    opts.variaveisConfirmadas?.length
      ? opts.variaveisConfirmadas
      : await detectarVariaveisComIa(texto)

  const pares = paresDeVariaveis(variaveis)
  const previewOriginal = texto.slice(0, 50000)
  const previewClone = previewComMarcadores(previewOriginal, pares)

  if (isDocx) {
    const templateBuffer = substituirLiteraisNoDocx(opts.buffer, pares)
    return {
      previewOriginal,
      previewClone,
      templateBuffer,
      variaveis,
      avisoPdf: false,
      mimeTemplate:
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    }
  }

  // PDF ou outro: template aproximado em DOCX (fidelidade limitada)
  const templateBuffer = await docxAproximadoDoTexto(previewClone)
  return {
    previewOriginal,
    previewClone,
    templateBuffer,
    variaveis,
    avisoPdf: isPdf,
    mimeTemplate:
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  }
}

export { AVISO_PDF_FIDELIDADE } from './client'
