/**
 * Preenchimento puro de DOCX (sem I/O de rede) — usável em testes.
 */

import Docxtemplater from 'docxtemplater'
import PizZip from 'pizzip'
import { PLACEHOLDER_CAMPO_VAZIO } from '@/lib/modelos/constantes'

/** Remove parágrafos vazios consecutivos (mantém no máximo 1 seguidos). */
export function limparParagrafosVaziosConsecutivos(xml: string): string {
  const paraRe = /<w:p\b[^>]*>[\s\S]*?<\/w:p>/g
  const partes: { raw: string; vazio: boolean }[] = []
  let last = 0
  let m: RegExpExecArray | null
  while ((m = paraRe.exec(xml))) {
    if (m.index > last) {
      partes.push({ raw: xml.slice(last, m.index), vazio: false })
    }
    const raw = m[0]
    partes.push({ raw, vazio: !/<w:t[\s>]/.test(raw) })
    last = m.index + raw.length
  }
  if (last < xml.length) partes.push({ raw: xml.slice(last), vazio: false })

  const out: string[] = []
  let vaziosSeguidos = 0
  for (const p of partes) {
    if (!p.raw.startsWith('<w:p')) {
      out.push(p.raw)
      vaziosSeguidos = 0
      continue
    }
    if (p.vazio) {
      vaziosSeguidos += 1
      if (vaziosSeguidos <= 1) out.push(p.raw)
      continue
    }
    vaziosSeguidos = 0
    out.push(p.raw)
  }
  return out.join('')
}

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
  const outZip = doc.getZip()
  for (const nome of Object.keys(outZip.files)) {
    if (!/^word\/(document|header\d*|footer\d*)\.xml$/i.test(nome)) continue
    const file = outZip.file(nome)
    if (!file || file.dir) continue
    const xml = file.asText()
    const limpo = limparParagrafosVaziosConsecutivos(xml)
    if (limpo !== xml) outZip.file(nome, limpo)
  }
  return Buffer.from(
    outZip.generate({ type: 'nodebuffer', compression: 'DEFLATE' }),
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
