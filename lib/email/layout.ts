/**
 * Template base de e-mail da Marple (HTML inline + text/plain).
 * Usar em todos os envios Resend do app.
 */

const AMARELO = '#D4AF37'
const AMARELO_BTN = '#E8C547'
const TEXTO = '#1a1a1a'
const MUTED = '#5c5c5c'
const FUNDO = '#f4f4f5'
const CARD = '#ffffff'
const BORDA = '#e8e8ea'
const SUPORTE = 'https://marple.com.br'
const PRIVACIDADE = 'https://marple.com.br/privacidade'

export function escapeEmailHtml(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function appBase(): string {
  const raw =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.VERCEL_URL?.trim() ||
    'https://marple.com.br'
  if (raw.startsWith('http')) return raw.replace(/\/$/, '')
  return `https://${raw.replace(/\/$/, '')}`
}

export type EmailLayoutOpts = {
  titulo: string
  /** HTML do corpo (já escapado onde necessário). */
  corpoHtml: string
  /** CTA principal opcional. */
  cta?: { href: string; label: string }
  /** Pré-header (inbox preview). */
  preheader?: string
  /** Texto puro obrigatório. */
  textoAlternativo: string
  /** Ano no rodapé. */
  ano?: number
}

/** Cartão 600px, fundo claro, botão amarelo, rodapé LGPD. */
export function renderEmailLayout(opts: EmailLayoutOpts): { html: string; text: string } {
  const base = appBase()
  const logo = `${base}/logo.png`
  const ano = opts.ano ?? new Date().getFullYear()
  const preheader = opts.preheader || opts.titulo

  const ctaBlock = opts.cta
    ? `
          <tr>
            <td align="center" style="padding:4px 36px 8px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
              <a href="${escapeEmailHtml(opts.cta.href)}"
                 style="display:inline-block;min-height:48px;line-height:48px;padding:0 28px;background:${AMARELO_BTN};color:#18213A;font-weight:700;font-size:16px;text-decoration:none;border-radius:10px;">
                ${escapeEmailHtml(opts.cta.label)}
              </a>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 36px 20px;font-size:13px;line-height:1.5;color:${MUTED};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;word-break:break-all;">
              Se o botão não funcionar, abra este link:<br/>
              <a href="${escapeEmailHtml(opts.cta.href)}" style="color:${AMARELO};">${escapeEmailHtml(opts.cta.href)}</a>
            </td>
          </tr>`
    : ''

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <meta name="color-scheme" content="light dark"/>
  <meta name="supported-color-schemes" content="light dark"/>
  <title>${escapeEmailHtml(opts.titulo)}</title>
  <style>
    @media (prefers-color-scheme: dark) {
      .marple-bg { background:#111113 !important; }
      .marple-card { background:#1c1c1e !important; border-color:#333 !important; }
      .marple-title, .marple-body { color:#f5f5f5 !important; }
      .marple-muted { color:#a1a1aa !important; }
    }
    @media only screen and (max-width:620px) {
      .marple-card-wrap { padding:16px 10px !important; }
      .marple-pad { padding:24px 18px !important; }
    }
  </style>
</head>
<body class="marple-bg" style="margin:0;padding:0;background:${FUNDO};">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">
    ${escapeEmailHtml(preheader)}
  </div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="marple-bg" style="background:${FUNDO};">
    <tr>
      <td align="center" class="marple-card-wrap" style="padding:28px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="marple-card" style="max-width:600px;background:${CARD};border:1px solid ${BORDA};border-radius:14px;">
          <tr>
            <td class="marple-pad" style="padding:32px 36px 8px;text-align:center;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
              <img src="${logo}" alt="Marple" width="48" height="48" style="display:inline-block;border:0;border-radius:10px;"/>
              <div style="margin-top:10px;font-size:20px;font-weight:700;letter-spacing:0.3px;">
                <span style="color:${TEXTO};">Mar</span><span style="color:${AMARELO};">ple</span>
              </div>
            </td>
          </tr>
          <tr>
            <td class="marple-pad marple-body" style="padding:12px 36px 8px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
              <h1 class="marple-title" style="margin:0 0 14px;font-size:22px;line-height:1.3;color:${TEXTO};font-weight:700;">
                ${escapeEmailHtml(opts.titulo)}
              </h1>
              <div class="marple-body" style="font-size:15px;line-height:1.65;color:${TEXTO};">
                ${opts.corpoHtml}
              </div>
            </td>
          </tr>
${ctaBlock}
          <tr>
            <td class="marple-pad marple-muted" style="padding:16px 36px 28px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;line-height:1.55;color:${MUTED};border-top:1px solid ${BORDA};">
              Marple — IA jurídica para advogados previdenciários<br/>
              <a href="${SUPORTE}" style="color:${AMARELO};">Suporte</a>
              ·
              <a href="${PRIVACIDADE}" style="color:${AMARELO};">Privacidade (LGPD)</a><br/>
              © ${ano} Marple
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`

  return { html, text: opts.textoAlternativo.trim() }
}

export type EmailDocumentoOpts = {
  tituloDocumento: string
  escritorio: string
  url: string
  temAnexoDocx?: boolean
}

/** E-mail: petição pronta + link (+ menção a anexo .docx). */
export function emailDocumentoPronto(opts: EmailDocumentoOpts): { html: string; text: string } {
  const titulo = 'Sua petição está pronta'
  const nomeDoc = escapeEmailHtml(opts.tituloDocumento)
  const escritorio = escapeEmailHtml(opts.escritorio)
  const anexoLinha = opts.temAnexoDocx
    ? `<p style="margin:0 0 12px;">Este e-mail inclui o arquivo <strong>.docx</strong> da petição em anexo, além do link abaixo.</p>`
    : ''
  const corpoHtml = `
    <p style="margin:0 0 12px;"><strong>${escritorio}</strong> compartilhou o documento <strong>${nomeDoc}</strong> com você.</p>
    ${anexoLinha}
    <p style="margin:0 0 4px;">Abra o documento para visualizar e baixar.</p>
  `
  const text = [
    titulo,
    '',
    `${opts.escritorio} compartilhou o documento "${opts.tituloDocumento}" com você.`,
    opts.temAnexoDocx ? 'O arquivo .docx da petição segue em anexo.' : '',
    '',
    `Abrir documento: ${opts.url}`,
    '',
    'Marple — IA jurídica para advogados previdenciários',
    `Suporte: ${SUPORTE}`,
    `Privacidade (LGPD): ${PRIVACIDADE}`,
  ]
    .filter(Boolean)
    .join('\n')

  return renderEmailLayout({
    titulo,
    preheader: `${opts.escritorio}: ${opts.tituloDocumento}`,
    corpoHtml,
    cta: { href: opts.url, label: 'Abrir documento' },
    textoAlternativo: text,
  })
}

export type EmailAuthLinkOpts = {
  titulo: string
  intro: string
  url: string
  ctaLabel: string
  /** Ex.: "Este link expira em 15 minutos". */
  avisoExpiracao?: string
}

/** Links de auth (redefinir senha / confirmar cadastro). */
export function emailAuthLink(opts: EmailAuthLinkOpts): { html: string; text: string } {
  const aviso = opts.avisoExpiracao
    ? `<p style="margin:12px 0 0;color:${MUTED};font-size:14px;"><strong>${escapeEmailHtml(opts.avisoExpiracao)}</strong></p>`
    : ''
  const corpoHtml = `
    <p style="margin:0 0 12px;">${escapeEmailHtml(opts.intro)}</p>
    ${aviso}
  `
  const text = [
    opts.titulo,
    '',
    opts.intro,
    opts.avisoExpiracao || '',
    '',
    `${opts.ctaLabel}: ${opts.url}`,
    '',
    'Marple — IA jurídica para advogados previdenciários',
  ]
    .filter(Boolean)
    .join('\n')

  return renderEmailLayout({
    titulo: opts.titulo,
    corpoHtml,
    cta: { href: opts.url, label: opts.ctaLabel },
    textoAlternativo: text,
  })
}
