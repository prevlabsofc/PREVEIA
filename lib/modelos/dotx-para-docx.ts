/**
 * Converte .dotx → .docx trocando o content-type principal de template para document.
 */

import PizZip from 'pizzip'

const CT_TEMPLATE =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.template.main+xml'
const CT_DOCUMENT =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml'

export function ehDotx(nomeOuMime: string): boolean {
  const s = nomeOuMime.toLowerCase()
  return s.endsWith('.dotx') || s.includes('wordprocessingml.template')
}

export function converterDotxParaDocx(buffer: Buffer): Buffer {
  const zip = new PizZip(buffer)
  const ctFile = zip.file('[Content_Types].xml')
  if (!ctFile) return buffer
  let xml = ctFile.asText()
  if (!xml.includes(CT_TEMPLATE)) return buffer
  xml = xml.split(CT_TEMPLATE).join(CT_DOCUMENT)
  zip.file('[Content_Types].xml', xml)
  return Buffer.from(
    zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' }),
  )
}

/** Se for .dotx, converte; senão devolve o buffer. */
export function garantirDocx(
  buffer: Buffer,
  nomeArquivo: string,
): { buffer: Buffer; nome: string } {
  if (!ehDotx(nomeArquivo)) {
    const nome = nomeArquivo.toLowerCase().endsWith('.docx')
      ? nomeArquivo
      : nomeArquivo.replace(/\.dotx$/i, '.docx')
    return { buffer, nome }
  }
  const convertido = converterDotxParaDocx(buffer)
  const nome = nomeArquivo.replace(/\.dotx$/i, '.docx')
  return { buffer: convertido, nome }
}
