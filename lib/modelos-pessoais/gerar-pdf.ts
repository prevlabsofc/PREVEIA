/**
 * PDF simples a partir do texto já preenchido (prévia do modelo).
 * Não tenta converter DOCX pixel-a-pixel — acompanha o DOCX gerado.
 * Logo opcional no topo (~2 cm), alinhada à esquerda ou centro.
 */

import { jsPDF } from 'jspdf'
import { LOGO_MAX_H_PX, normalizarLogoAlign, type LogoAlign } from '@/lib/documento-logo-prefs'
import { PLACEHOLDER_PREENCHER, aplicarDadosNoPreview } from './preview-utils'

export { aplicarDadosNoPreview }

/** ~96 dpi → pt (1 px ≈ 0.75 pt). */
const LOGO_MAX_H_PT = Math.round(LOGO_MAX_H_PX * 0.75)

function desenharLogo(
  doc: InstanceType<typeof jsPDF>,
  dataUrl: string,
  align: LogoAlign,
  margin: number,
  pageW: number,
  y: number,
): number {
  try {
    const fmt = /image\/jpe?g/i.test(dataUrl) ? 'JPEG' : 'PNG'
    // Proporção aproximada; jsPDF ajusta pela altura máxima.
    const h = LOGO_MAX_H_PT
    const w = Math.min(160, h * 2.2)
    const x =
      align === 'center' ? (pageW - w) / 2 : margin
    doc.addImage(dataUrl, fmt, x, y, w, h)
    return y + h + 10
  } catch {
    return y
  }
}

export function gerarPdfDoTexto(opts: {
  titulo: string
  texto: string
  cabecalho?: string | null
  /** Data-URL da logo (já embutida). */
  logoDataUrl?: string | null
  logoAlign?: LogoAlign | null
  incluirLogo?: boolean
}): Buffer {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const margin = 56
  const pageW = doc.internal.pageSize.getWidth()
  const pageH = doc.internal.pageSize.getHeight()
  const maxW = pageW - margin * 2
  let y = margin

  const incluirLogo = opts.incluirLogo !== false
  const logoSrc = incluirLogo ? String(opts.logoDataUrl || '').trim() : ''
  if (logoSrc.startsWith('data:image/')) {
    y = desenharLogo(
      doc,
      logoSrc,
      normalizarLogoAlign(opts.logoAlign),
      margin,
      pageW,
      y,
    )
  }

  doc.setFont('times', 'bold')
  doc.setFontSize(12)
  const titulo = (opts.titulo || 'Documento').slice(0, 120)
  const tituloLines = doc.splitTextToSize(titulo, maxW) as string[]
  for (const line of tituloLines) {
    doc.text(line, margin, y)
    y += 16
  }
  y += 8

  if (opts.cabecalho) {
    doc.setFont('times', 'normal')
    doc.setFontSize(9)
    const cabLines = doc.splitTextToSize(opts.cabecalho, maxW) as string[]
    for (const line of cabLines) {
      if (y > pageH - margin) {
        doc.addPage()
        y = margin
      }
      doc.text(line, margin, y)
      y += 12
    }
    y += 10
  }

  doc.setFont('times', 'normal')
  doc.setFontSize(11)
  const corpo = (opts.texto || '')
    .replace(/\{\{[^}]+\}\}/g, PLACEHOLDER_PREENCHER)
    .slice(0, 80_000)
  const linhas = doc.splitTextToSize(corpo, maxW) as string[]

  for (const line of linhas) {
    if (y > pageH - margin) {
      doc.addPage()
      y = margin
    }
    // Destaque visual de placeholders (amarelo suave)
    if (line.includes(PLACEHOLDER_PREENCHER)) {
      const w = doc.getTextWidth(line)
      doc.setFillColor(255, 243, 176)
      doc.rect(margin - 2, y - 10, Math.min(w + 4, maxW + 4), 13, 'F')
    }
    doc.text(line, margin, y)
    y += 14
  }

  const ab = doc.output('arraybuffer')
  return Buffer.from(ab)
}
