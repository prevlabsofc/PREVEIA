/**
 * Aplica as MESMAS operações de parágrafo no .docx original (OOXML),
 * preservando runs/estilo, imagens, cabeçalho, rodapé e campos.
 *
 * A prévia HTML NÃO é a fonte do arquivo final.
 */

import 'server-only'
import PizZip from 'pizzip'
import type { ParagrafoOp } from '@/lib/editor/paragrafo-ops'

const W_P = /<w:p\b[\s\S]*?<\/w:p>/g
const W_T = /<w:t(\s[^>]*)?>([^<]*)<\/w:t>/g
const COMPLEXO_XML =
  /<w:drawing\b|<w:pict\b|<w:object\b|<w:tbl\b|<w:txbxContent\b|<a:blip\b|<v:imagedata\b/i

export type ParagrafoDocxMeta = {
  id: string
  index: number
  texto: string
  complexo: boolean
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

function textoDoParagrafoXml(pXml: string): string {
  const parts: string[] = []
  for (const m of pXml.matchAll(W_T)) {
    parts.push(unescapeXml(m[2] || ''))
  }
  return parts.join('')
}

function paragrafoEhComplexo(pXml: string): boolean {
  return COMPLEXO_XML.test(pXml)
}

/** Lista parágrafos do document.xml com ids p0..pn (corpo do documento). */
export function listarParagrafosDocx(buffer: Buffer): ParagrafoDocxMeta[] {
  const zip = new PizZip(buffer)
  const doc = zip.file('word/document.xml')
  if (!doc) return []
  const xml = doc.asText()
  const matches = Array.from(xml.matchAll(W_P))
  return matches.map((m, index) => {
    const pXml = m[0]
    return {
      id: `p${index}`,
      index,
      texto: textoDoParagrafoXml(pXml),
      complexo: paragrafoEhComplexo(pXml),
    }
  })
}

/**
 * Substitui o texto visível de um <w:p> mantendo o primeiro run com estilo
 * e esvaziando os demais (preserva rPr do primeiro).
 */
function substituirTextoParagrafoXml(pXml: string, novoTexto: string): string {
  const runs = Array.from(pXml.matchAll(W_T))
  if (!runs.length) {
    // Sem <w:t>: tenta inserir um run mínimo antes de </w:p>
    const paraEsc = escapeXml(novoTexto)
    if (/<\/w:p>/.test(pXml)) {
      return pXml.replace(
        /<\/w:p>/,
        `<w:r><w:t xml:space="preserve">${paraEsc}</w:t></w:r></w:p>`,
      )
    }
    return pXml
  }

  let out = pXml
  // Do fim para o início para não invalidar índices
  for (let i = runs.length - 1; i >= 0; i--) {
    const m = runs[i]!
    const attrs = m[1] || ''
    const attrsComSpace =
      /\bxml:space=/.test(attrs) || i > 0
        ? attrs
        : `${attrs} xml:space="preserve"`
    const texto = i === 0 ? escapeXml(novoTexto) : ''
    const replacement = `<w:t${attrsComSpace}>${texto}</w:t>`
    const start = m.index ?? 0
    out = out.slice(0, start) + replacement + out.slice(start + m[0].length)
  }
  return out
}

function clonarParagrafoComTexto(pXmlModelo: string, novoTexto: string): string {
  // Remove drawings do clone para não duplicar imagens
  let limpo = pXmlModelo
    .replace(/<w:drawing\b[\s\S]*?<\/w:drawing>/gi, '')
    .replace(/<w:pict\b[\s\S]*?<\/w:pict>/gi, '')
    .replace(/<w:object\b[\s\S]*?<\/w:object>/gi, '')
  return substituirTextoParagrafoXml(limpo, novoTexto)
}

export type ResultadoApplyDocx = {
  buffer: Buffer
  avisos: string[]
  aplicadas: number
}

/**
 * Aplica ops no buffer .docx original.
 * Ops usam ids pN alinhados à ordem dos <w:p> no document.xml no momento
 * em que a sessão de edição começou (snapshot).
 */
export function aplicarOpsNoDocx(
  buffer: Buffer,
  ops: ParagrafoOp[],
): ResultadoApplyDocx {
  const zip = new PizZip(buffer)
  const docFile = zip.file('word/document.xml')
  if (!docFile) {
    return { buffer, avisos: ['document.xml ausente no .docx'], aplicadas: 0 }
  }

  let xml = docFile.asText()
  const avisos: string[] = []
  let aplicadas = 0

  // Trabalhamos com lista mutável de parágrafos (strings XML)
  type Slot = { id: string; xml: string; removed?: boolean }
  const slots: Slot[] = Array.from(xml.matchAll(W_P)).map((m, i) => ({
    id: `p${i}`,
    xml: m[0],
  }))

  // Mapa id original → índice atual (atualizado após insert/remove)
  const idToIndex = new Map<string, number>()
  slots.forEach((s, i) => idToIndex.set(s.id, i))

  for (const op of ops) {
    const idx = idToIndex.get(op.id)
    if (idx == null || idx < 0 || idx >= slots.length) {
      avisos.push(`Parágrafo ${op.id} não encontrado no .docx`)
      continue
    }
    const slot = slots[idx]!
    if (slot.removed) {
      avisos.push(`Parágrafo ${op.id} já removido`)
      continue
    }

    if (paragrafoEhComplexo(slot.xml)) {
      avisos.push(
        `Parágrafo ${op.id} contém imagem/forma/tabela — formatação pode mudar`,
      )
    }

    if (op.op === 'replace') {
      slot.xml = substituirTextoParagrafoXml(slot.xml, op.texto ?? '')
      aplicadas++
      continue
    }

    if (op.op === 'remove') {
      slot.removed = true
      aplicadas++
      continue
    }

    if (op.op === 'insert_after') {
      const clone = clonarParagrafoComTexto(slot.xml, op.texto ?? '')
      const novoId = `ins_${op.id}_${aplicadas}`
      slots.splice(idx + 1, 0, { id: novoId, xml: clone })
      // Reindexa mapa a partir de idx
      idToIndex.clear()
      slots.forEach((s, i) => {
        if (!s.removed) idToIndex.set(s.id, i)
      })
      aplicadas++
    }
  }

  // Reconstrói document.xml substituindo a sequência de <w:p> do body
  const vivos = slots.filter((s) => !s.removed).map((s) => s.xml)
  const bodyMatch = xml.match(/<w:body\b[^>]*>[\s\S]*<\/w:body>/i)
  if (!bodyMatch) {
    return {
      buffer,
      avisos: [...avisos, 'w:body não encontrado'],
      aplicadas: 0,
    }
  }

  const bodyXml = bodyMatch[0]
  // sectPr costuma ser o último filho de body — preservar
  const sectPr = bodyXml.match(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/i)?.[0] || ''
  const openTag = bodyXml.match(/^<w:body\b[^>]*>/i)?.[0] || '<w:body>'
  const novoBody = `${openTag}${vivos.join('')}${sectPr}</w:body>`
  xml = xml.slice(0, bodyMatch.index!) + novoBody + xml.slice(bodyMatch.index! + bodyMatch[0].length)

  zip.file('word/document.xml', xml)
  const out = Buffer.from(
    zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' }),
  )
  return { buffer: out, avisos, aplicadas }
}
