/**
 * Extração e substituição de texto em DOCX preservando o XML (runs, estilos).
 * Não reescreve o documento — só troca trechos literais por {{marcadores}}.
 */

import PizZip from 'pizzip'

const WT_REGEX = /<w:t(\s[^>]*)?>([^<]*)<\/w:t>/g

export function extrairTextoDocx(buffer: Buffer): string {
  const zip = new PizZip(buffer)
  const parts: string[] = []
  for (const nome of Object.keys(zip.files)) {
    if (!/^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/i.test(nome)) continue
    const xml = zip.file(nome)?.asText()
    if (!xml) continue
    const textos = Array.from(xml.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)).map((m) => m[1])
    if (textos.length) parts.push(textos.join(''))
  }
  return parts.join('\n\n').replace(/\s+/g, ' ').trim()
}

/**
 * Substitui ocorrências literais de `de` por `para` dentro dos nós <w:t>,
 * inclusive quando o texto está fragmentado em vários runs consecutivos.
 */
export function substituirLiteraisNoDocx(
  buffer: Buffer,
  pares: Array<{ de: string; para: string }>,
): Buffer {
  const zip = new PizZip(buffer)
  const limpos = pares
    .map((p) => ({ de: p.de.trim(), para: p.para }))
    .filter((p) => p.de.length >= 2)
    .sort((a, b) => b.de.length - a.de.length)

  if (!limpos.length) return buffer

  for (const nome of Object.keys(zip.files)) {
    if (!/^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/i.test(nome)) continue
    const file = zip.file(nome)
    if (!file) continue
    let xml = file.asText()
    for (const { de, para } of limpos) {
      xml = substituirTodasOcorrencias(xml, de, para)
    }
    zip.file(nome, xml)
  }

  return Buffer.from(zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' }))
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function unescapeXml(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
}

function substituirTodasOcorrencias(xml: string, de: string, para: string): string {
  if (!de || para.includes(de)) {
    const deEsc = escapeXml(de)
    const paraEsc = escapeXml(para)
    return xml.includes(deEsc) ? xml.split(deEsc).join(paraEsc) : xml
  }

  let atual = xml
  for (let depth = 0; depth < 80; depth++) {
    const next = substituirUmaOcorrencia(atual, de, para)
    if (next === atual) break
    atual = next
  }
  return atual
}

/**
 * 1) Match íntegro em um único <w:t>.
 * 2) Se atravessa vários runs, junta no primeiro e esvazia os demais.
 */
function substituirUmaOcorrencia(xml: string, de: string, para: string): string {
  const deEsc = escapeXml(de)
  const paraEsc = escapeXml(para)

  const idxSimples = xml.indexOf(deEsc)
  if (idxSimples >= 0) {
    return xml.slice(0, idxSimples) + paraEsc + xml.slice(idxSimples + deEsc.length)
  }

  const matches = Array.from(xml.matchAll(WT_REGEX))
  if (!matches.length) return xml

  type Run = { attrs: string; text: string; index: number; length: number }
  const runs: Run[] = matches.map((m) => ({
    attrs: m[1] || '',
    text: unescapeXml(m[2]),
    index: m.index ?? 0,
    length: m[0].length,
  }))

  const concat = runs.map((r) => r.text).join('')
  const pos = concat.indexOf(de)
  if (pos < 0) return xml

  const end = pos + de.length
  let acc = 0
  let startRun = -1
  let startOff = 0
  let endRun = -1
  let endOff = 0
  for (let i = 0; i < runs.length; i++) {
    const next = acc + runs[i].text.length
    if (startRun < 0 && pos < next) {
      startRun = i
      startOff = pos - acc
    }
    if (end <= next) {
      endRun = i
      endOff = end - acc
      break
    }
    acc = next
  }
  if (startRun < 0 || endRun < 0) return xml

  const novoPrimeiro =
    runs[startRun].text.slice(0, startOff) + para + runs[endRun].text.slice(endOff)

  let out = xml
  for (let i = endRun; i >= startRun; i--) {
    const run = runs[i]
    const novoTexto = i === startRun ? novoPrimeiro : ''
    const replacement = `<w:t${run.attrs}>${escapeXml(novoTexto)}</w:t>`
    out = out.slice(0, run.index) + replacement + out.slice(run.index + run.length)
  }
  return out
}

/** Gera preview textual com marcadores a partir do texto original + pares. */
export function previewComMarcadores(
  textoOriginal: string,
  pares: Array<{ de: string; para: string }>,
): string {
  let t = textoOriginal
  const ordenados = [...pares]
    .filter((p) => p.de.trim().length >= 2)
    .sort((a, b) => b.de.length - a.de.length)
  for (const { de, para } of ordenados) {
    t = t.split(de).join(para)
  }
  return t
}
