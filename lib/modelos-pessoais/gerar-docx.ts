/**
 * Gera DOCX final a partir do template clonado (com {{marcadores}}) via docxtemplater.
 * NÃO reescreve o texto com IA — só preenche variáveis.
 * Campo sem valor → "[preencher]" (nunca inventa dado).
 */

import Docxtemplater from 'docxtemplater'
import PizZip from 'pizzip'
import { PLACEHOLDER_PREENCHER } from './preview-utils'

export { PLACEHOLDER_PREENCHER }

export function gerarDocxDeTemplate(
  templateBuffer: Buffer,
  dados: Record<string, string>,
): Buffer {
  const normalizados: Record<string, string> = {}
  for (const [k, v] of Object.entries(dados)) {
    const s = v == null ? '' : String(v).trim()
    normalizados[k] = s.length ? s : PLACEHOLDER_PREENCHER
  }

  const zip = new PizZip(templateBuffer)
  const doc = new Docxtemplater(zip, {
    paragraphLoop: true,
    linebreaks: true,
    delimiters: { start: '{{', end: '}}' },
    nullGetter: () => PLACEHOLDER_PREENCHER,
  })

  // docxtemplater v3+: render(data)
  doc.render(normalizados)

  return Buffer.from(doc.getZip().generate({ type: 'nodebuffer', compression: 'DEFLATE' }))
}
