'use client'

import { EdicaoAoVivoChat } from '@/components/ia/EdicaoAoVivoChat'

type Props = {
  htmlAtual: string
  onAplicar: (html: string) => void
  onDesfazerProposta: (htmlAntes: string) => void
  /** Chamado ao Aceitar — persistir versão origem=chat se desejado. */
  onAceitar?: (htmlFinal: string, meta?: { docxBase64?: string | null }) => void
  documentId?: string | null
  isLight?: boolean
  /** Bytes do .docx original — fidelidade no aceite. */
  docxBase64?: string | null
}

/**
 * Chat lateral do editor: edição por parágrafo com prévia ao vivo.
 * Consome 1 mensagem de cota por pedido (servidor).
 * Edição manual no TipTap NÃO passa por aqui / não consome cota.
 */
export function ChatEdicaoPanel({
  htmlAtual,
  onAplicar,
  onDesfazerProposta: _onDesfazer,
  onAceitar,
  documentId = null,
  isLight = true,
  docxBase64 = null,
}: Props) {
  // TipTap usa HTML; a API de ops trabalha com texto/parágrafos.
  // Converte HTML grosso → texto plano por <p>/<br> para o stream.
  const textoPlano = htmlParaTextoParagrafos(htmlAtual)

  return (
    <EdicaoAoVivoChat
      documentId={documentId}
      textoInicial={textoPlano}
      isLight={isLight}
      docxBase64={docxBase64}
      onTextoFinalChange={(texto) => {
        onAplicar(textoParaHtmlBasico(texto))
      }}
      onSalvo={(texto, meta) => {
        const html = textoParaHtmlBasico(texto)
        onAplicar(html)
        onAceitar?.(html, meta)
      }}
    />
  )
}

function htmlParaTextoParagrafos(html: string): string {
  if (!html) return ''
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<\/h[1-6]>/gi, '\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd()
}

function textoParaHtmlBasico(texto: string): string {
  const linhas = (texto || '').split(/\n/)
  if (!linhas.length) return '<p></p>'
  return linhas
    .map((l) => {
      const esc = l
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
      return `<p>${esc || '<br>'}</p>`
    })
    .join('')
}
