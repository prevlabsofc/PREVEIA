/** E-mail do link do portal via Resend. */

import { escapeEmailHtml, renderEmailLayout } from '@/lib/email/layout'

export async function enviarEmailPortal(opts: {
  to: string
  nomeCliente: string | null
  escritorio: string | null
  url: string
}): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) return false

  const { Resend } = await import('resend')
  const resend = new Resend(apiKey)
  const nome = opts.nomeCliente || 'Cliente'
  const escritorio = opts.escritorio || 'seu escritório'

  const { html, text } = renderEmailLayout({
    titulo: 'Seu portal do caso',
    preheader: `${escritorio} enviou o link do portal`,
    corpoHtml: `
      <p style="margin:0 0 12px;">Olá, <strong>${escapeEmailHtml(nome)}</strong>.</p>
      <p style="margin:0 0 12px;">
        <strong>${escapeEmailHtml(escritorio)}</strong> enviou um link seguro para você
        acompanhar o andamento do caso e enviar documentos.
      </p>
      <p style="margin:0 0 4px;color:#5c5c5c;font-size:14px;">
        O link é pessoal e temporário. Não compartilhe com terceiros.
      </p>
    `,
    cta: { href: opts.url, label: 'Abrir meu portal' },
    textoAlternativo: [
      'Seu portal do caso',
      '',
      `Olá, ${nome}.`,
      `${escritorio} enviou um link seguro para acompanhar o caso.`,
      '',
      `Abrir portal: ${opts.url}`,
      '',
      'Marple — IA jurídica para advogados previdenciários',
    ].join('\n'),
  })

  try {
    const { logResendError, RESEND_REPLY_TO, resendFromEmail } = await import(
      '@/lib/resend-from'
    )
    const { error } = await resend.emails.send({
      from: resendFromEmail(),
      replyTo: RESEND_REPLY_TO,
      to: opts.to,
      subject: `Seu portal do caso — ${escritorio}`,
      html,
      text,
    })
    if (error) {
      logResendError('portal-cliente', error)
      return false
    }
    return true
  } catch (e) {
    const { logResendError } = await import('@/lib/resend-from')
    logResendError('portal-cliente', e)
    return false
  }
}
