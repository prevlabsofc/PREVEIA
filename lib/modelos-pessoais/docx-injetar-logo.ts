/**
 * Injeta logo no cabeçalho de um DOCX já gerado (template preenchido).
 * Sem logo / incluir_logo=false → devolve o buffer intacto (sem espaço vazio).
 */

import {
  AlignmentType,
  Document,
  Header,
  ImageRun,
  Packer,
  Paragraph,
} from 'docx'
import PizZip from 'pizzip'
import {
  LOGO_MAX_H_PX,
  normalizarLogoAlign,
  type LogoAlign,
} from '@/lib/documento-logo-prefs'

function dataUrlParaBytes(
  dataUrl: string,
): { data: Uint8Array; type: 'png' | 'jpg' } | null {
  const m = dataUrl.match(/^data:image\/(png|jpe?g|webp);base64,(.+)$/i)
  if (!m) return null
  const type: 'png' | 'jpg' = /png/i.test(m[1] || '') ? 'png' : 'jpg'
  try {
    return { data: new Uint8Array(Buffer.from(m[2] || '', 'base64')), type }
  } catch {
    return null
  }
}

function dimensoes(bytes: Uint8Array): { w: number; h: number } | null {
  if (bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50) {
    const w = (bytes[16]! << 24) | (bytes[17]! << 16) | (bytes[18]! << 8) | bytes[19]!
    const h = (bytes[20]! << 24) | (bytes[21]! << 16) | (bytes[22]! << 8) | bytes[23]!
    if (w > 0 && h > 0) return { w, h }
  }
  return null
}

/**
 * Gera um DOCX mínimo só com header+logo e copia header/media para o alvo.
 */
export async function injetarLogoCabecalhoDocx(
  docxBuf: Buffer,
  opts: {
    logoDataUrl?: string | null
    align?: LogoAlign | null
    incluirLogo?: boolean
  },
): Promise<Buffer> {
  if (opts.incluirLogo === false) return docxBuf
  const dataUrl = String(opts.logoDataUrl || '').trim()
  if (!dataUrl.startsWith('data:image/')) return docxBuf

  const img = dataUrlParaBytes(dataUrl)
  if (!img || img.data.length < 32) return docxBuf

  const align = normalizarLogoAlign(opts.align)
  const dim = dimensoes(img.data)
  const ratio = dim && dim.h > 0 ? dim.w / dim.h : 2
  let h = LOGO_MAX_H_PX
  let w = Math.round(h * ratio)
  if (w > 220) {
    w = 220
    h = Math.max(1, Math.round(w / ratio))
  }

  const donor = new Document({
    sections: [
      {
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment:
                  align === 'center' ? AlignmentType.CENTER : AlignmentType.LEFT,
                spacing: { after: 80 },
                children: [
                  new ImageRun({
                    data: img.data,
                    transformation: { width: w, height: h },
                    type: img.type,
                  }),
                ],
              }),
            ],
          }),
        },
        children: [new Paragraph({ children: [] })],
      },
    ],
  })

  const donorBuf = Buffer.from(await Packer.toBuffer(donor))
  const donorZip = new PizZip(donorBuf)
  const targetZip = new PizZip(docxBuf)

  const headerNames = Object.keys(donorZip.files).filter(
    (n) => /^word\/header\d+\.xml$/i.test(n) || /^word\/media\//i.test(n),
  )
  if (!headerNames.some((n) => /header\d+\.xml$/i.test(n))) return docxBuf

  // Copia headers + mídia do donor
  for (const name of Object.keys(donorZip.files)) {
    if (/^word\/header\d+\.xml$/i.test(name) || /^word\/media\//i.test(name)) {
      const f = donorZip.file(name)
      if (!f) continue
      targetZip.file(name, f.asUint8Array())
    }
  }

  // Copia rels de header do donor
  for (const name of Object.keys(donorZip.files)) {
    if (/^word\/_rels\/header\d+\.xml\.rels$/i.test(name)) {
      const f = donorZip.file(name)
      if (f) targetZip.file(name, f.asUint8Array())
    }
  }

  // Garante Content_Types para header + imagens
  const ctFile = targetZip.file('[Content_Types].xml')
  if (ctFile) {
    let ct = ctFile.asText()
    if (!/Override[^>]*PartName="\/word\/header1\.xml"/i.test(ct)) {
      ct = ct.replace(
        '</Types>',
        '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/></Types>',
      )
    }
    if (!/Extension="png"/i.test(ct)) {
      ct = ct.replace(
        '</Types>',
        '<Default Extension="png" ContentType="image/png"/></Types>',
      )
    }
    if (!/Extension="jpeg"|Extension="jpg"/i.test(ct)) {
      ct = ct.replace(
        '</Types>',
        '<Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="jpg" ContentType="image/jpeg"/></Types>',
      )
    }
    targetZip.file('[Content_Types].xml', ct)
  }

  // Liga header1 no document.xml.rels
  const relsPath = 'word/_rels/document.xml.rels'
  const relsFile = targetZip.file(relsPath)
  if (relsFile) {
    let rels = relsFile.asText()
    if (!/Target="header1\.xml"/i.test(rels)) {
      const ids = [...rels.matchAll(/Id="rId(\d+)"/gi)].map((m) => Number(m[1]))
      const next = (ids.length ? Math.max(...ids) : 1) + 1
      const rid = `rId${next}`
      rels = rels.replace(
        '</Relationships>',
        `<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/></Relationships>`,
      )
      targetZip.file(relsPath, rels)

      // Referência no sectPr do document.xml
      const docFile = targetZip.file('word/document.xml')
      if (docFile) {
        let docXml = docFile.asText()
        if (!/w:headerReference[^>]*w:type="default"/i.test(docXml)) {
          const headerRef = `<w:headerReference w:type="default" r:id="${rid}"/>`
          if (/<w:sectPr[\s>]/i.test(docXml)) {
            docXml = docXml.replace(/(<w:sectPr[^>]*>)/i, `$1${headerRef}`)
          } else if (/<\/w:body>/i.test(docXml)) {
            docXml = docXml.replace(
              /<\/w:body>/i,
              `<w:sectPr>${headerRef}</w:sectPr></w:body>`,
            )
          }
          targetZip.file('word/document.xml', docXml)
        }
      }
    }
  }

  return Buffer.from(targetZip.generate({ type: 'nodebuffer', compression: 'DEFLATE' }))
}
