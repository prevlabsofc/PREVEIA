/**
 * Combina folha de rosto + petição no mesmo .docx (modo CAPA).
 * Seção 1 = folha (sem numeração, quebra nextPage);
 * Seção 2 = petição (pgNumType start=1; NUMPAGES → SECTIONPAGES).
 *
 * Biblioteca: PizZip + XML OOXML (mesma stack da folha/matriz SD).
 */

import PizZip from 'pizzip'
import { extrairSectPr } from '@/lib/seguro-defeso/docx-xml'

function bodyInner(xml: string): string {
  const m = xml.match(/<w:body[^>]*>([\s\S]*)<\/w:body>/i)
  return m ? m[1] : ''
}

function stripSectPr(body: string): { conteudo: string; sectPr: string } {
  const sectPr = extrairSectPr(body) || ''
  const conteudo = sectPr
    ? body.replace(sectPr, '').replace(/\s+$/, '')
    : body
  return { conteudo, sectPr }
}

/** SectPr da folha: nextPage, sem pgNumType. */
function sectPrFolha(base: string): string {
  let s = base || '<w:sectPr/>'
  if (!/<w:type\b/i.test(s)) {
    s = s.replace(
      /<w:sectPr([^>]*)>/i,
      '<w:sectPr$1><w:type w:val="nextPage"/>',
    )
  } else {
    s = s.replace(/<w:type\b[^]*?\/>/i, '<w:type w:val="nextPage"/>')
  }
  s = s.replace(/<w:pgNumType\b[^]*?\/>/gi, '')
  // Desliga ligação com cabeçalho/rodapé anterior (própria seção)
  s = garantirTitlePgOff(s)
  return s
}

function garantirTitlePgOff(sect: string): string {
  // Mantém titlePg da petição intacto na seção 2; na folha removemos se houver
  return sect.replace(/<w:titlePg\b[^]*?\/>/gi, '')
}

/** SectPr da petição: reinicia numeração em 1. */
function sectPrPeticao(base: string): string {
  let s = base || '<w:sectPr/>'
  if (/<w:pgNumType\b/i.test(s)) {
    s = s.replace(
      /<w:pgNumType\b[^]*?\/>/i,
      '<w:pgNumType w:start="1"/>',
    )
  } else {
    s = s.replace(
      /<\/w:sectPr>/i,
      '<w:pgNumType w:start="1"/></w:sectPr>',
    )
  }
  s = s.replace(/<w:type\b[^]*?\/>/gi, '')
  return s
}

/**
 * Troca NUMPAGES por SECTIONPAGES em todos os footers/headers do zip.
 * Obrigatório no modo capa: NUMPAGES contaria a folha.
 */
export function trocarNumpagesPorSectionpagesEmZip(zip: PizZip): void {
  const nomes = Object.keys(zip.files).filter(
    (n) =>
      /^word\/(header|footer)\d*\.xml$/i.test(n) ||
      n === 'word/document.xml',
  )
  for (const nome of nomes) {
    const f = zip.file(nome)
    if (!f) continue
    let xml = f.asText()
    if (!/NUMPAGES/i.test(xml)) continue
    xml = xml.replace(/\bNUMPAGES\b/g, 'SECTIONPAGES')
    zip.file(nome, xml)
  }
}

/** Remove campos PAGE/NUMPAGES/SECTIONPAGES do XML (rodapé da folha sem número). */
export function stripCamposPaginaXml(xml: string): string {
  let out = xml
  // fldSimple
  out = out.replace(
    /<w:fldSimple\b[^>]*w:instr="[^"]*(?:PAGE|NUMPAGES|SECTIONPAGES)[^"]*"[^>]*>[\s\S]*?<\/w:fldSimple>/gi,
    '',
  )
  // Complex field: begin … instrText … end
  out = out.replace(
    /<w:r\b[^>]*>\s*<w:fldChar\b[^>]*w:fldCharType="begin"[\s\S]*?<w:fldChar\b[^>]*w:fldCharType="end"\s*\/>\s*<\/w:r>/gi,
    (bloco) =>
      /(?:PAGE|NUMPAGES|SECTIONPAGES)/i.test(bloco) ? '' : bloco,
  )
  // instrText solto (fallback)
  out = out.replace(
    /<w:instrText\b[^>]*>[^<]*(?:PAGE|NUMPAGES|SECTIONPAGES)[^<]*<\/w:instrText>/gi,
    '<w:instrText xml:space="preserve"> </w:instrText>',
  )
  return out
}

/**
 * Copia header/footer da folha para o zip da petição com prefixo FR,
 * e devolve refs XML para inserir no sectPr da folha.
 * Atalho pragmático: se a folha não tiver header/footer próprios,
 * reutiliza os da petição sem link (sem número no rodapé da folha).
 */
function anexarCabecalhosFolha(
  zipPet: PizZip,
  zipFolha: PizZip,
): { headerRefXml: string; footerRefXml: string } {
  const relsPath = 'word/_rels/document.xml.rels'
  const relsFile = zipPet.file(relsPath)
  let rels = relsFile?.asText() || ''
  if (!rels) {
    return { headerRefXml: '', footerRefXml: '' }
  }

  const maxId = Math.max(
    0,
    ...[...rels.matchAll(/Id="rId(\d+)"/g)].map((m) => Number(m[1]) || 0),
  )
  let nextId = maxId + 1

  let headerRefXml = ''
  let footerRefXml = ''

  const headerFolha = zipFolha.file('word/header1.xml')
  if (headerFolha) {
    const nome = 'headerFR1.xml'
    zipPet.file(`word/${nome}`, headerFolha.asText())
    const rid = `rId${nextId++}`
    rels = rels.replace(
      /<\/Relationships>/i,
      `<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="${nome}"/>\n</Relationships>`,
    )
    headerRefXml = `<w:headerReference w:type="default" r:id="${rid}"/>`
  }

  const footerFolha = zipFolha.file('word/footer1.xml')
  if (footerFolha) {
    const nome = 'footerFR1.xml'
    const footerXml = stripCamposPaginaXml(footerFolha.asText())
    zipPet.file(`word/${nome}`, footerXml)
    const rid = `rId${nextId++}`
    rels = rels.replace(
      /<\/Relationships>/i,
      `<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="${nome}"/>\n</Relationships>`,
    )
    footerRefXml = `<w:footerReference w:type="default" r:id="${rid}"/>`
  }

  zipPet.file(relsPath, rels)
  return { headerRefXml, footerRefXml }
}

function injetarRefsNoSectPr(
  sect: string,
  headerRefXml: string,
  footerRefXml: string,
): string {
  let s = sect
  // Remove refs antigas da folha (herdadas do modelo) para não colidir
  if (headerRefXml) {
    s = s.replace(/<w:headerReference\b[^]*?\/>/gi, '')
  }
  if (footerRefXml) {
    s = s.replace(/<w:footerReference\b[^]*?\/>/gi, '')
  }
  const inj = `${headerRefXml}${footerRefXml}`
  if (!inj) return s
  if (/<w:sectPr[^>]*\/>/i.test(s)) {
    return s.replace(
      /<w:sectPr([^>]*)\s*\/>/i,
      `<w:sectPr$1>${inj}</w:sectPr>`,
    )
  }
  return s.replace(/<w:sectPr([^>]*)>/i, `<w:sectPr$1>${inj}`)
}

/**
 * Retorna buffer .docx: folha (sem nº) + quebra de seção + petição (nº desde 1).
 */
export function combinarFolhaComPeticaoDocx(
  folhaBuf: Buffer,
  peticaoBuf: Buffer,
): Buffer {
  const zipFolha = new PizZip(folhaBuf)
  const zipPet = new PizZip(peticaoBuf)

  const xmlFolha = zipFolha.file('word/document.xml')?.asText()
  const xmlPet = zipPet.file('word/document.xml')?.asText()
  if (!xmlFolha || !xmlPet) {
    throw new Error('document.xml ausente ao combinar folha + petição')
  }

  const bodyF = stripSectPr(bodyInner(xmlFolha))
  const bodyP = stripSectPr(bodyInner(xmlPet))

  const { headerRefXml, footerRefXml } = anexarCabecalhosFolha(
    zipPet,
    zipFolha,
  )

  let sectFolha = sectPrFolha(bodyF.sectPr || bodyP.sectPr)
  sectFolha = injetarRefsNoSectPr(sectFolha, headerRefXml, footerRefXml)
  const sectPet = sectPrPeticao(bodyP.sectPr || bodyF.sectPr)

  // Seção da folha termina com sectPr dentro de pPr (quebra nextPage);
  // petição usa o sectPr final do body.
  const novoBody =
    `${bodyF.conteudo}` +
    `<w:p><w:pPr>${sectFolha}</w:pPr></w:p>` +
    `${bodyP.conteudo}` +
    sectPet

  const novoXml = xmlPet.replace(
    /<w:body[^>]*>[\s\S]*<\/w:body>/i,
    `<w:body>${novoBody}</w:body>`,
  )
  zipPet.file('word/document.xml', novoXml)

  trocarNumpagesPorSectionpagesEmZip(zipPet)

  // Copia media da folha que a petição não tiver (logo etc.) — best-effort
  for (const nome of Object.keys(zipFolha.files)) {
    if (!nome.startsWith('word/media/')) continue
    if (zipPet.file(nome)) continue
    const f = zipFolha.file(nome)
    if (f && !f.dir) {
      zipPet.file(nome, f.asUint8Array())
    }
  }

  return Buffer.from(
    zipPet.generate({ type: 'nodebuffer', compression: 'DEFLATE' }),
  )
}
