/**
 * Sanitização de HTML/Markdown renderizado (SEC-2).
 * Server: strip tags perigosas. Client: usar rehype-sanitize no ReactMarkdown.
 */

const TAGS_PERIGOSAS =
  /<\/?(?:script|iframe|object|embed|form|link|meta|base|svg|math)[^>]*>/gi
const EVENTOS = /\son\w+\s*=\s*(['"]).*?\1/gi
const JS_URL = /\s(href|src|xlink:href)\s*=\s*(['"])\s*javascript:[^'"]*\2/gi
const DATA_HTML = /\s(href|src)\s*=\s*(['"])\s*data:text\/html[^'"]*\2/gi

/** Remove vetores XSS óbvios de HTML. */
export function sanitizarHtml(html: string): string {
  return String(html || '')
    .replace(TAGS_PERIGOSAS, '')
    .replace(EVENTOS, '')
    .replace(JS_URL, ' $1="#"')
    .replace(DATA_HTML, ' $1="#"')
}

/** Schema rehype-sanitize seguro para chat/editor/cartilhas/portal. */
export const REHYPE_SANITIZE_SCHEMA = {
  tagNames: [
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'p',
    'br',
    'hr',
    'ul',
    'ol',
    'li',
    'strong',
    'em',
    'b',
    'i',
    'u',
    's',
    'del',
    'code',
    'pre',
    'blockquote',
    'a',
    'table',
    'thead',
    'tbody',
    'tr',
    'th',
    'td',
    'span',
    'div',
  ],
  attributes: {
    a: ['href', 'title', 'rel', 'target'],
    code: ['className'],
    span: ['className'],
    div: ['className'],
    th: ['align'],
    td: ['align'],
  },
  protocols: {
    href: ['http', 'https', 'mailto'],
  },
} as const
