/**
 * Preenchimento puro de DOCX (sem I/O de rede) — usável em testes.
 */

import Docxtemplater from 'docxtemplater'
import PizZip from 'pizzip'
import { PLACEHOLDER_CAMPO_VAZIO } from '@/lib/modelos/constantes'

export function preencherTemplateDocx(
  templateBuffer: Buffer,
  dadosNested: Record<string, unknown>,
): Buffer {
  const zip = new PizZip(templateBuffer)
  const doc = new Docxtemplater(zip, {
    paragraphLoop: true,
    linebreaks: true,
    delimiters: { start: '{{', end: '}}' },
    nullGetter: () => PLACEHOLDER_CAMPO_VAZIO,
  })
  doc.render(dadosNested)
  return Buffer.from(
    doc.getZip().generate({ type: 'nodebuffer', compression: 'DEFLATE' }),
  )
}

/** Verifica se restou algum {{ no XML do documento. */
export function sobrouMarcadorNoDocx(buffer: Buffer): string[] {
  const zip = new PizZip(buffer)
  const sobras: string[] = []
  for (const nome of Object.keys(zip.files)) {
    if (!/^word\/(document|header\d*|footer\d*)\.xml$/i.test(nome)) continue
    const xml = zip.file(nome)?.asText() || ''
    const matches = xml.match(/\{\{[^}]+\}\}/g)
    if (matches) {
      for (const m of matches) {
        if (!sobras.includes(m)) sobras.push(m)
      }
    }
  }
  return sobras
}
