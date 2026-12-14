/**
 * DOCX do Seguro-Defeso (modelo fixo) — layout alinhado ao SM rural / matriz.
 */

import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  ImageRun,
  Packer,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  type IBorderOptions,
} from 'docx'
import type { DadosAdvogadoPeticao } from '@/lib/peticao-export'
import {
  type ConteudoSeguroDefeso,
  parseConteudoSeguroDefeso,
} from '@/lib/seguro-defeso'
import { textoRodapeSeguroDefeso } from '@/lib/peticao-seguro-defeso'

const FONT = 'Times New Roman'
const SIZE = 24
const SIZE_SM = 20
const PAGE_W = 11906
const MARGINS = {
  top: 1418,
  header: 567,
  bottom: 1134,
  footer: 567,
  left: 1701,
  right: 1134,
}
const CONTENT_W = PAGE_W - MARGINS.left - MARGINS.right
const NAVY = '0A2540'
const thinBorder: IBorderOptions = {
  style: BorderStyle.SINGLE,
  size: 4,
  color: 'C5D0E0',
}
const thinBorders = {
  top: thinBorder,
  bottom: thinBorder,
  left: thinBorder,
  right: thinBorder,
}

function run(
  text: string,
  opts: { bold?: boolean; size?: number; italics?: boolean } = {},
) {
  return new TextRun({
    text,
    font: FONT,
    size: opts.size ?? SIZE,
    bold: opts.bold,
    italics: opts.italics,
  })
}

function p(
  text: string,
  opts: {
    bold?: boolean
    center?: boolean
    indent?: boolean
    spaceAfter?: number
  } = {},
) {
  return new Paragraph({
    alignment: opts.center ? AlignmentType.CENTER : AlignmentType.BOTH,
    spacing: { after: opts.spaceAfter ?? 160, line: 360 },
    indent: opts.indent ? { firstLine: 709 } : undefined,
    children: [run(text, { bold: opts.bold })],
  })
}

function cell(text: string, opts: { bold?: boolean; width: number; fill?: string }) {
  return new TableCell({
    width: { size: opts.width, type: WidthType.DXA },
    borders: thinBorders,
    shading: opts.fill ? { fill: opts.fill } : undefined,
    children: [
      new Paragraph({
        children: [run(text, { bold: opts.bold, size: SIZE_SM })],
      }),
    ],
  })
}

async function fetchImage(
  src: string | null | undefined,
): Promise<{ bytes: Uint8Array; w: number; h: number } | null> {
  if (!src) return null
  try {
    if (src.startsWith('data:image/')) {
      const b64 = src.split(',')[1] || ''
      const bytes = Uint8Array.from(Buffer.from(b64, 'base64'))
      return { bytes, w: 500, h: 280 }
    }
    if (/^https?:\/\//i.test(src)) {
      const res = await fetch(src)
      if (!res.ok) return null
      const buf = new Uint8Array(await res.arrayBuffer())
      return { bytes: buf, w: 500, h: 280 }
    }
  } catch {
    return null
  }
  return null
}

export async function montarDocxSeguroDefeso(opts: {
  text: string
  adv: DadosAdvogadoPeticao
  conteudo?: ConteudoSeguroDefeso | null
}): Promise<Buffer | null> {
  const c = opts.conteudo || parseConteudoSeguroDefeso(opts.text)
  if (!c) return null

  const children: (Paragraph | Table)[] = []

  children.push(
    p(String(opts.adv.office_name || opts.adv.name || '').toUpperCase(), {
      bold: true,
      center: true,
    }),
  )
  children.push(p(c.enderecamento, { bold: true }))
  children.push(p(c.qualificacao, { indent: true }))
  children.push(p(c.tituloAcao, { bold: true, center: true }))
  children.push(p(c.emFace, { indent: true }))

  for (const secao of c.secoes) {
    children.push(
      new Paragraph({
        spacing: { before: 240, after: 120 },
        children: [run(secao.titulo, { bold: true, size: 22 })],
      }),
    )
    for (const b of secao.blocos) {
      if (b.tipo === 'subtitulo') {
        children.push(p(b.texto, { bold: true }))
      } else if (b.tipo === 'paragrafo' || b.tipo === 'entrevista') {
        for (const parte of b.texto.split(/\n\n+/).filter(Boolean)) {
          children.push(p(parte.trim(), { indent: true }))
        }
      } else if (b.tipo === 'citacao') {
        children.push(p(b.texto, { indent: true }))
      } else if (b.tipo === 'timeline') {
        const tl = b.qual === '01' ? c.timeline01 : c.timeline02
        children.push(p(tl.titulo, { bold: true, center: true }))
        for (const ev of tl.eventos) {
          children.push(p(`${ev.data} — ${ev.titulo}`, { indent: false }))
        }
      } else if (b.tipo === 'quadro') {
        const q = b.qual === '01' ? c.quadro01 : c.quadro02
        children.push(p(q.titulo, { bold: true, center: true }))
        const w1 = Math.floor(CONTENT_W * 0.45)
        const w2 = CONTENT_W - w1
        children.push(
          new Table({
            width: { size: CONTENT_W, type: WidthType.DXA },
            rows: q.rows.map(
              (r, i) =>
                new TableRow({
                  children: [
                    cell(r.campo, {
                      bold: true,
                      width: w1,
                      fill: i % 2 === 0 ? 'F5F5F5' : 'FFFFFF',
                    }),
                    cell(r.valor, {
                      width: w2,
                      fill: i % 2 === 0 ? 'F5F5F5' : 'FFFFFF',
                    }),
                  ],
                }),
            ),
          }),
        )
        if (b.qual === '02') children.push(p(c.quadro02.fonte))
      } else if (b.tipo === 'figura') {
        const fig = c.figuras[b.index]
        if (!fig) continue
        children.push(p(fig.titulo, { bold: true, center: true }))
        const img = await fetchImage(fig.src)
        if (img) {
          children.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new ImageRun({
                  data: img.bytes,
                  transformation: { width: img.w, height: img.h },
                  type: 'png',
                }),
              ],
            }),
          )
        } else if (fig.avisoSemAnexo) {
          children.push(p(fig.avisoSemAnexo))
        }
        children.push(p(fig.legenda))
      } else if (b.tipo === 'demonstrativo') {
        const d = c.demonstrativo
        children.push(p(d.titulo, { bold: true, center: true }))
        for (const m of d.meta) children.push(p(`${m.campo}: ${m.valor}`))
        const cols = [2200, 2200, 2300, CONTENT_W - 6700]
        children.push(
          new Table({
            width: { size: CONTENT_W, type: WidthType.DXA },
            rows: [
              new TableRow({
                children: [
                  cell('Parcela', { bold: true, width: cols[0], fill: '1A3A5C' }),
                  cell('Valor devido', { bold: true, width: cols[1], fill: '1A3A5C' }),
                  cell('Valor recebido', { bold: true, width: cols[2], fill: '1A3A5C' }),
                  cell('Saldo', { bold: true, width: cols[3], fill: '1A3A5C' }),
                ],
              }),
              ...d.rows.map(
                (r) =>
                  new TableRow({
                    children: [
                      cell(r.parcela, {
                        bold: /^total$/i.test(r.parcela),
                        width: cols[0],
                        fill: /^total$/i.test(r.parcela) ? 'C8A951' : undefined,
                      }),
                      cell(r.valorDevido, {
                        width: cols[1],
                        fill: /^total$/i.test(r.parcela) ? 'C8A951' : undefined,
                      }),
                      cell(r.valorRecebido, {
                        width: cols[2],
                        fill: /^total$/i.test(r.parcela) ? 'C8A951' : undefined,
                      }),
                      cell(r.saldoDevedor, {
                        width: cols[3],
                        fill: /^total$/i.test(r.parcela) ? 'C8A951' : undefined,
                      }),
                    ],
                  }),
              ),
            ],
          }),
        )
        for (const n of d.notas) children.push(p(n, { indent: true }))
        children.push(p('Fundamentação legal:', { bold: true }))
        for (const f of d.fundamentacao) children.push(p(f))
      }
    }
  }

  children.push(p(c.fechamento, { indent: true }))
  children.push(p(c.localDataLinha, { center: true }))
  if (c.nomeEscritorio) {
    children.push(p(c.nomeEscritorio.toUpperCase(), { bold: true, center: true }))
  }
  for (const a of c.assinaturas) {
    children.push(p(a.nome, { center: true, bold: true }))
    children.push(p(a.oab, { center: true }))
  }

  const rodapeTxt = textoRodapeSeguroDefeso(opts.adv)
  const doc = new Document({
    styles: {
      default: {
        document: {
          run: { font: FONT, size: SIZE },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: PAGE_W, height: 16838 },
            margin: MARGINS,
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                border: {
                  bottom: { style: BorderStyle.SINGLE, size: 6, color: NAVY },
                },
                children: [],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                border: {
                  top: {
                    style: BorderStyle.SINGLE,
                    size: 6,
                    color: '999999',
                    space: 8,
                  },
                },
                children: [
                  run(`${rodapeTxt}  ·  `, { size: 16 }),
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    font: FONT,
                    size: 16,
                  }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  })

  return Buffer.from(await Packer.toBuffer(doc))
}
