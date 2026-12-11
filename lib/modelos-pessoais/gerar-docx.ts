/**
 * Gera DOCX final a partir do template clonado (com {{marcadores}}) via docxtemplater.
 * NÃO reescreve o texto com IA — só preenche variáveis.
 */

import Docxtemplater from 'docxtemplater'
import PizZip from 'pizzip'

export function gerarDocxDeTemplate(
  templateBuffer: Buffer,
  dados: Record<string, string>,
): Buffer {
  const zip = new PizZip(templateBuffer)
  const doc = new Docxtemplater(zip, {
    paragraphLoop: true,
    linebreaks: true,
    delimiters: { start: '{{', end: '}}' },
    nullGetter: () => '',
  })

  // docxtemplater v3+: render(data)
  doc.render(dados)

  return Buffer.from(doc.getZip().generate({ type: 'nodebuffer', compression: 'DEFLATE' }))
}
