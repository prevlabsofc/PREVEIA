/**
 * Round-trip DOCX ↔ HTML para o editor TipTap.
 *
 * Stack: mammoth (docx→html) + pacote `docx` já no projeto (html→docx).
 * Limitação conhecida: estilos avançados do Word (tabelas complexas, headers
 * nativos, campos, tracked changes, etc.) não são preservados fielmente.
 */

import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
  type IParagraphOptions,
} from 'docx'

export type ResultadoImportDocx = {
  html: string
  mensagens: string[]
}

const MAMMOTH_STYLE_MAP = [
  "p[style-name='Heading 1'] => h1:fresh",
  "p[style-name='Heading 2'] => h2:fresh",
  "p[style-name='Heading 3'] => h3:fresh",
  'u => u',
  'strike => s',
]

/**
 * Converte .docx (ArrayBuffer) em HTML editável no TipTap.
 * Node: mammoth exige `{ buffer }`; browser: `{ arrayBuffer }`.
 */
export async function docxParaHtml(
  buffer: ArrayBuffer,
): Promise<ResultadoImportDocx> {
  const mammoth = await import('mammoth')
  const opts = { styleMap: MAMMOTH_STYLE_MAP }
  const isNode = typeof window === 'undefined'
  const result = isNode
    ? await mammoth.convertToHtml({ buffer: Buffer.from(buffer) }, opts)
    : await mammoth.convertToHtml({ arrayBuffer: buffer }, opts)
  return {
    html: result.value || '<p></p>',
    mensagens: (result.messages || []).map((m) => m.message),
  }
}

/** Mensagem amigável quando o .docx do modelo não carrega. */
export function mensagemErroModeloDocx(erro: unknown): string {
  const raw = erro instanceof Error ? erro.message : String(erro || '')
  if (/could not find file in options|arrayBuffer|buffer/i.test(raw)) {
    return 'O arquivo deste modelo não foi encontrado. Envie o modelo novamente.'
  }
  if (/arquivo template indisponível|not_found|arquivo_indisponivel|404/i.test(raw)) {
    return 'O arquivo deste modelo não foi encontrado. Envie o modelo novamente.'
  }
  return raw || 'Não foi possível abrir o modelo.'
}

type InlineRun = {
  text: string
  bold?: boolean
  italic?: boolean
  underline?: boolean
  highlight?: boolean
  fontSize?: number
  fontFamily?: string
}

function parseInline(node: Node, base: InlineRun = { text: '' }): InlineRun[] {
  if (node.nodeType === Node.TEXT_NODE) {
    const t = node.textContent || ''
    if (!t) return []
    return [{ ...base, text: t }]
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return []
  const el = node as HTMLElement
  const tag = el.tagName.toLowerCase()
  const next: InlineRun = { ...base }
  if (tag === 'strong' || tag === 'b') next.bold = true
  if (tag === 'em' || tag === 'i') next.italic = true
  if (tag === 'u') next.underline = true
  if (tag === 'mark') next.highlight = true
  const style = el.getAttribute('style') || ''
  const sizeMatch = style.match(/font-size:\s*([\d.]+)px/i)
  if (sizeMatch) next.fontSize = Math.round(parseFloat(sizeMatch[1]) * 0.75) // px≈pt*0.75 half-points later
  const fontMatch = style.match(/font-family:\s*([^;]+)/i)
  if (fontMatch) next.fontFamily = fontMatch[1].replace(/['"]/g, '').split(',')[0].trim()

  if (tag === 'br') return [{ ...next, text: '\n' }]

  const out: InlineRun[] = []
  el.childNodes.forEach((child) => {
    out.push(...parseInline(child, next))
  })
  return out
}

function alinhamentoDe(el: HTMLElement): (typeof AlignmentType)[keyof typeof AlignmentType] | undefined {
  const align = (el.style.textAlign || el.getAttribute('align') || '').toLowerCase()
  if (align === 'center') return AlignmentType.CENTER
  if (align === 'right') return AlignmentType.RIGHT
  if (align === 'justify') return AlignmentType.BOTH
  if (align === 'left') return AlignmentType.LEFT
  return undefined
}

function runsParaTextRuns(runs: InlineRun[]): TextRun[] {
  return runs
    .filter((r) => r.text.length > 0)
    .map(
      (r) =>
        new TextRun({
          text: r.text,
          bold: r.bold,
          italics: r.italic,
          underline: r.underline ? {} : undefined,
          highlight: r.highlight ? 'yellow' : undefined,
          font: r.fontFamily,
          // docx usa half-points; se veio de px convertidos grosseiramente
          size: r.fontSize ? Math.max(16, Math.round(r.fontSize * 2)) : undefined,
        }),
    )
}

function elementoParaParagrafos(el: HTMLElement): Paragraph[] {
  const tag = el.tagName.toLowerCase()
  const align = alinhamentoDe(el)
  const runs = parseInline(el)

  if (tag === 'h1' || tag === 'h2' || tag === 'h3') {
    const level =
      tag === 'h1'
        ? HeadingLevel.HEADING_1
        : tag === 'h2'
          ? HeadingLevel.HEADING_2
          : HeadingLevel.HEADING_3
    return [
      new Paragraph({
        heading: level,
        alignment: align,
        children: runsParaTextRuns(runs),
      }),
    ]
  }

  if (tag === 'ul' || tag === 'ol') {
    const ordered = tag === 'ol'
    const items: Paragraph[] = []
    el.querySelectorAll(':scope > li').forEach((li) => {
      const liRuns = parseInline(li)
      const base = {
        alignment: alinhamentoDe(li as HTMLElement),
        children: runsParaTextRuns(liRuns),
      }
      const opts: IParagraphOptions = ordered
        ? { ...base, numbering: { level: 0, reference: 'editor-numbered' } }
        : { ...base, bullet: { level: 0 } }
      items.push(new Paragraph(opts))
    })
    return items
  }

  if (tag === 'p' || tag === 'div') {
    return [
      new Paragraph({
        alignment: align,
        children: runsParaTextRuns(runs.length ? runs : [{ text: '' }]),
      }),
    ]
  }

  // fallback: trata como parágrafo
  if (runs.some((r) => r.text.trim())) {
    return [
      new Paragraph({
        alignment: align,
        children: runsParaTextRuns(runs),
      }),
    ]
  }
  return []
}

/**
 * HTML do TipTap → Blob .docx (para stub de download / integração futura).
 * Não dispara download — quem chama decide (DownloadButtons / Prompt E).
 */
export async function htmlParaDocxBlob(
  html: string,
  titulo = 'documento',
): Promise<Blob> {
  const wrapper = document.createElement('div')
  wrapper.innerHTML = html || '<p></p>'

  const children: Paragraph[] = []
  const tops = Array.from(wrapper.children) as HTMLElement[]
  if (tops.length === 0) {
    children.push(new Paragraph({ children: [new TextRun(wrapper.textContent || '')] }))
  } else {
    for (const el of tops) {
      children.push(...elementoParaParagrafos(el))
    }
  }

  const doc = new Document({
    title: titulo,
    numbering: {
      config: [
        {
          reference: 'editor-numbered',
          levels: [
            {
              level: 0,
              format: 'decimal',
              text: '%1.',
              alignment: AlignmentType.LEFT,
            },
          ],
        },
      ],
    },
    sections: [
      {
        properties: {},
        children: children.length
          ? children
          : [new Paragraph({ children: [new TextRun('')] })],
      },
    ],
  })

  return Packer.toBlob(doc)
}
