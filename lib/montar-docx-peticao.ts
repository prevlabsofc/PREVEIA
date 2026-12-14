/**
 * Ponto único de montagem DOCX de petição.
 * SM Rural → template estruturado; demais → parágrafos editáveis genéricos.
 */

import {
  AlignmentType,
  Document,
  Footer,
  Header,
  ImageRun,
  Packer,
  PageNumber,
  Paragraph,
  TextRun,
  UnderlineType,
} from 'docx'
import {
  type DadosAdvogadoPeticao,
  type EstiloPeticao,
  limparMarkdownResidual,
  marcarBlocoFinal,
  margensDocxTwips,
  prepararTextoPeticao,
} from '@/lib/peticao-export'
import {
  LOGO_MAX_H_PX,
  normalizarLogoAlign,
} from '@/lib/documento-logo-prefs'
import {
  AGENT_SM_RURAL,
  isSmRuralStructured,
  textoRodapeSm,
} from '@/lib/peticao-sm-rural'
import {
  type AssinaturaDocx,
  type TimelinePngCliente,
  montarDocxSmRural,
} from '@/lib/peticao-sm-rural-docx'

const FONT = 'Times New Roman'

async function fetchLogoBytes(
  url: string,
): Promise<{ data: Uint8Array; type: 'png' | 'jpg' } | null> {
  try {
    const src = String(url || '').trim()
    if (!src) return null
    if (src.startsWith('data:image/')) {
      const m = src.match(/^data:image\/(png|jpe?g|webp);base64,(.+)$/i)
      if (!m) return null
      const type: 'png' | 'jpg' = /png/i.test(m[1] || '') ? 'png' : 'jpg'
      return { data: new Uint8Array(Buffer.from(m[2] || '', 'base64')), type }
    }
    const res = await fetch(src)
    if (!res.ok) return null
    const buf = new Uint8Array(await res.arrayBuffer())
    const ct = (res.headers.get('content-type') || '').toLowerCase()
    const type: 'png' | 'jpg' = ct.includes('png') ? 'png' : 'jpg'
    return { data: buf, type }
  } catch {
    return null
  }
}

function dimensoesPngJpeg(bytes: Uint8Array): { w: number; h: number } | null {
  if (bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50) {
    const w = (bytes[16]! << 24) | (bytes[17]! << 16) | (bytes[18]! << 8) | bytes[19]!
    const h = (bytes[20]! << 24) | (bytes[21]! << 16) | (bytes[22]! << 8) | bytes[23]!
    if (w > 0 && h > 0) return { w, h }
  }
  if (bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let i = 2
    while (i + 9 < bytes.length) {
      if (bytes[i] !== 0xff) break
      const marker = bytes[i + 1]!
      const len = (bytes[i + 2]! << 8) | bytes[i + 3]!
      if (marker === 0xc0 || marker === 0xc2) {
        const h = (bytes[i + 5]! << 8) | bytes[i + 6]!
        const w = (bytes[i + 7]! << 8) | bytes[i + 8]!
        if (w > 0 && h > 0) return { w, h }
        break
      }
      i += 2 + len
    }
  }
  return null
}

async function montarCabecalhoGenerico(adv: DadosAdvogadoPeticao): Promise<Paragraph[]> {
  const nomeEscritorio = String(adv.office_name || adv.name || 'Advogado')
  const oabUf = String(adv.oab_uf || adv.estado || '').toUpperCase()
  const oabNum = String(adv.oab_number || '')
  const align = normalizarLogoAlign(adv.logo_align)
  const incluirLogo = adv.incluir_logo !== false
  const logoSrc = incluirLogo ? String(adv.logo_url || '').trim() : ''

  const textParas: Paragraph[] = [
    new Paragraph({
      alignment: align === 'center' ? AlignmentType.CENTER : AlignmentType.RIGHT,
      spacing: { after: 0 },
      children: [
        new TextRun({
          text: nomeEscritorio.toUpperCase(),
          bold: true,
          font: FONT,
          size: 22,
        }),
      ],
    }),
    new Paragraph({
      alignment: align === 'center' ? AlignmentType.CENTER : AlignmentType.RIGHT,
      spacing: { after: 80 },
      children: [
        new TextRun({
          text: `OAB/${oabUf} nº ${oabNum}`,
          font: FONT,
          size: 18,
        }),
      ],
    }),
  ]

  if (!logoSrc) return textParas

  const img = await fetchLogoBytes(logoSrc)
  if (!img) return textParas

  const dim = dimensoesPngJpeg(img.data)
  const ratio = dim && dim.h > 0 ? dim.w / dim.h : 2
  let h = LOGO_MAX_H_PX
  let w = Math.round(h * ratio)
  const maxW = 220
  if (w > maxW) {
    w = maxW
    h = Math.max(1, Math.round(w / ratio))
  }

  const logoPara = new Paragraph({
    alignment: align === 'center' ? AlignmentType.CENTER : AlignmentType.LEFT,
    spacing: { after: 60 },
    children: [
      new ImageRun({
        data: img.data,
        transformation: { width: w, height: h },
        type: img.type,
      }),
    ],
  })

  return align === 'center' ? [logoPara, ...textParas] : [logoPara, ...textParas]
}

async function montarDocxGenerico(opts: {
  text: string
  adv: DadosAdvogadoPeticao
  estilo: EstiloPeticao
}): Promise<Buffer> {
  const prepared = prepararTextoPeticao(opts.text, opts.adv)
  const marked = marcarBlocoFinal(prepared)
  const [antes, resto] = marked.split('<<<CLOSING>>>')
  const [closingRaw = '', depois = ''] = (resto || '').split('<<<END_CLOSING>>>')

  const headerChildren = await montarCabecalhoGenerico(opts.adv)

  const toParas = (
    block: string,
    align: (typeof AlignmentType)[keyof typeof AlignmentType] = AlignmentType.BOTH,
  ) =>
    block.split('\n').map((line) => {
      const trimmed = line.trim()
      const isSection =
        /^#{1,2}\s/.test(trimmed) ||
        /^\d+\.\s+[A-ZÀ-Ÿ]/.test(trimmed) ||
        /^[IVXLC]+\s*[–—\-.:)]/.test(trimmed)
      const isSub = /^###\s/.test(trimmed) || /^\d+\.\d+/.test(trimmed)
      const clean = limparMarkdownResidual(
        trimmed
          .replace(/^#{1,6}\s+/, '')
          .replace(/^>\s?/, '')
          .replace(/[|─]/g, ''),
      )
      const bold = isSection || isSub || /\*\*.+\*\*/.test(line)
      return new Paragraph({
        alignment: align,
        spacing: { after: isSection ? 200 : 120, line: 276 },
        indent: isSub
          ? { left: 0, firstLine: 0 }
          : isSection
            ? { firstLine: 0 }
            : { firstLine: Math.round(1.25 * 567) },
        children: [
          new TextRun({
            text: clean,
            font: FONT,
            size: isSection ? 24 : 22,
            bold: Boolean(bold),
            underline:
              opts.estilo === 'classico' && isSection
                ? { type: UnderlineType.SINGLE }
                : undefined,
          }),
        ],
      })
    })

  const margins = margensDocxTwips()
  const rodape = textoRodapeSm(opts.adv)
  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: margins.top,
              right: margins.right,
              bottom: margins.bottom,
              left: margins.left,
            },
          },
        },
        headers: {
          default: new Header({ children: headerChildren }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                children: [
                  new TextRun({
                    text: `${rodape}  ·  `,
                    font: FONT,
                    size: 16,
                    color: '555555',
                  }),
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    font: FONT,
                    size: 16,
                    color: '555555',
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: 'Documento gerado com auxílio de IA. Revisão e responsabilidade do advogado.',
                    font: FONT,
                    size: 14,
                    color: '888888',
                  }),
                ],
              }),
            ],
          }),
        },
        children: [
          ...toParas(antes || ''),
          ...toParas(closingRaw, AlignmentType.RIGHT),
          ...toParas(depois),
        ],
      },
    ],
  })

  return Buffer.from(await Packer.toBuffer(doc))
}

export async function montarDocxPeticao(opts: {
  text: string
  adv: DadosAdvogadoPeticao
  estilo?: EstiloPeticao
  agentType?: string | null
  sexoParteAutora?: string | null
  nomeCliente?: string | null
  timelinePng?: TimelinePngCliente | null
  assinatura?: AssinaturaDocx | null
}): Promise<Buffer> {
  const useSm =
    opts.agentType === AGENT_SM_RURAL || isSmRuralStructured(opts.text)

  if (useSm) {
    const dedicated = await montarDocxSmRural({
      text: opts.text,
      adv: opts.adv,
      sexoParteAutora: opts.sexoParteAutora,
      nomeCliente: opts.nomeCliente,
      timelinePng: opts.timelinePng,
      assinatura: opts.assinatura,
    })
    if (dedicated) return dedicated
  }

  const { AGENT_SEGURO_DEFESO, isSeguroDefesoStructured } = await import(
    '@/lib/peticao-seguro-defeso'
  )
  const useDefeso =
    opts.agentType === AGENT_SEGURO_DEFESO ||
    isSeguroDefesoStructured(opts.text)
  if (useDefeso) {
    const { montarDocxSeguroDefeso } = await import(
      '@/lib/peticao-seguro-defeso-docx'
    )
    const dedicated = await montarDocxSeguroDefeso({
      text: opts.text,
      adv: opts.adv,
    })
    if (dedicated) return dedicated
  }

  return montarDocxGenerico({
    text: opts.text,
    adv: opts.adv,
    estilo: opts.estilo || 'moderno',
  })
}
