/**
 * Texto/HTML → .docx no servidor (sem DOM).
 * Usado pelo Exportar tudo; formatação avançada não é preservada.
 */

import {
  AlignmentType,
  Document,
  Packer,
  Paragraph,
  TextRun,
} from 'docx'

function stripHtml(html: string): string {
  return String(html || '')
    .replace(/<\/(p|div|h[1-6]|li|br|tr)\s*>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** Converte conteúdo (HTML ou texto puro) em Buffer .docx. */
export async function conteudoParaDocxBuffer(
  conteudo: string,
  titulo = 'documento',
): Promise<Buffer> {
  const texto = /<\/?[a-z][\s\S]*>/i.test(conteudo)
    ? stripHtml(conteudo)
    : String(conteudo || '').trim()

  const linhas = (texto || '(vazio)').split('\n')
  const children = linhas.map(
    (linha) =>
      new Paragraph({
        alignment: AlignmentType.BOTH,
        spacing: { after: 120 },
        children: [
          new TextRun({
            text: linha || ' ',
            font: 'Times New Roman',
            size: 24, // 12pt
          }),
        ],
      }),
  )

  const doc = new Document({
    title: titulo,
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1134, right: 1134, bottom: 1134, left: 1134 },
          },
        },
        children,
      },
    ],
  })

  return Buffer.from(await Packer.toBuffer(doc))
}

export function slugArquivo(nome: string, fallback = 'arquivo'): string {
  const base = String(nome || fallback)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w.\- ]+/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 80)
  return base || fallback
}
