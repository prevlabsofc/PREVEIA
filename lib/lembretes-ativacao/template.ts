import { appBaseUrl, urlDescadastro } from './token-descadastro'

const DOURADO = '#D9A21B'
const AZUL = '#18213A'
const CREME = '#F7F3EA'
const CREME_CARD = '#FFFBF4'

function esc(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export type TemplateLembreteOpts = {
  userId: string
  primeiroNome: string
  titulo: string
  paragrafos: string[]
  lista?: string[]
  ctaHref: string
  ctaLabel: string
}

/** HTML responsivo (mobile + Gmail) com identidade Marple. */
export function htmlLembreteAtivacao(opts: TemplateLembreteOpts): string {
  const base = appBaseUrl()
  const logo = `${base}/logo.png`
  const unsub = urlDescadastro(opts.userId)
  const cta = opts.ctaHref.startsWith('http')
    ? opts.ctaHref
    : `${base}${opts.ctaHref.startsWith('/') ? '' : '/'}${opts.ctaHref}`

  const listaHtml =
    opts.lista && opts.lista.length > 0
      ? `<ul style="margin:16px 0 8px;padding-left:20px;color:${AZUL};font-size:15px;line-height:1.7;">
          ${opts.lista.map((item) => `<li style="margin-bottom:6px;">${esc(item)}</li>`).join('')}
        </ul>`
      : ''

  const paragrafos = opts.paragrafos
    .map(
      (p) =>
        `<p style="margin:0 0 14px;color:${AZUL};font-size:15px;line-height:1.65;">${esc(p)}</p>`
    )
    .join('')

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <meta name="color-scheme" content="light"/>
  <title>${esc(opts.titulo)}</title>
</head>
<body style="margin:0;padding:0;background:${CREME};font-family:Georgia,'Times New Roman',serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${CREME};">
    <tr>
      <td align="center" style="padding:28px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:${CREME_CARD};border:1px solid rgba(24,33,58,0.08);border-radius:16px;">
          <tr>
            <td style="padding:28px 28px 8px;text-align:center;">
              <img src="${logo}" alt="Marple" width="56" height="56" style="display:inline-block;border:0;border-radius:12px;"/>
              <div style="margin-top:10px;font-size:22px;font-weight:bold;letter-spacing:0.5px;">
                <span style="color:${AZUL};">Mar</span><span style="color:${DOURADO};">ple</span>
              </div>
              <div style="color:rgba(24,33,58,0.45);font-size:11px;letter-spacing:2px;margin-top:4px;font-family:Arial,Helvetica,sans-serif;">
                INTELIGÊNCIA JURÍDICA COM IA
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 28px 4px;">
              <h1 style="margin:0 0 16px;font-size:20px;line-height:1.35;color:${AZUL};font-weight:bold;">
                ${esc(opts.titulo)}
              </h1>
              <p style="margin:0 0 14px;color:${AZUL};font-size:15px;line-height:1.65;">
                Olá, ${esc(opts.primeiroNome)}!
              </p>
              ${paragrafos}
              ${listaHtml}
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:20px 28px 28px;">
              <a href="${esc(cta)}"
                 style="display:inline-block;background:${DOURADO};color:${AZUL};font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;padding:16px 32px;border-radius:12px;text-decoration:none;min-width:200px;">
                ${esc(opts.ctaLabel)}
              </a>
            </td>
          </tr>
          <tr>
            <td style="padding:0 28px 24px;border-top:1px solid rgba(24,33,58,0.08);">
              <p style="margin:20px 0 0;text-align:center;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.6;color:rgba(24,33,58,0.45);">
                © ${new Date().getFullYear()} Marple · contato@marple.com.br<br/>
                <a href="${esc(unsub)}" style="color:rgba(24,33,58,0.55);text-decoration:underline;">
                  Não quero receber estes lembretes
                </a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

export function primeiroNomeDe(nome: string | null | undefined, email?: string | null): string {
  const n = String(nome || '').trim()
  if (n) return n.split(/\s+/)[0] || n
  const e = String(email || '').split('@')[0]
  return e || 'doutor(a)'
}
