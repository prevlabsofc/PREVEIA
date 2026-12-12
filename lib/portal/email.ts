/** E-mail do link do portal via Resend. */

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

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

  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"/></head>
<body style="font-family: Georgia, serif; background: #0A0A0A; color: #fff; margin: 0; padding: 40px 20px;">
  <div style="max-width: 560px; margin: 0 auto;">
    <div style="text-align: center; margin-bottom: 32px;">
      <h1 style="font-size: 32px; font-weight: bold; margin: 0;">
        <span style="color: #fff;">Mar</span><span style="color: #D4AF37;">ple</span>
      </h1>
      <p style="color: #888; font-size: 12px; letter-spacing: 3px; margin: 4px 0 0;">PORTAL DO CLIENTE</p>
    </div>
    <div style="background: rgba(255,255,255,0.04); border: 1px solid rgba(212,175,55,0.2); border-radius: 16px; padding: 32px;">
      <h2 style="color: #D4AF37; font-size: 20px; margin: 0 0 16px;">Olá, ${escapeHtml(nome)}</h2>
      <p style="color: #ccc; line-height: 1.7; margin: 0 0 16px;">
        <strong style="color:#fff;">${escapeHtml(escritorio)}</strong> enviou um link seguro para você
        acompanhar o andamento do caso e enviar documentos.
      </p>
      <p style="color: #aaa; line-height: 1.6; margin: 0 0 24px; font-size: 14px;">
        O link é pessoal e temporário. Não compartilhe com terceiros.
      </p>
      <div style="text-align: center;">
        <a href="${opts.url}" style="display: inline-block; background: linear-gradient(135deg, #D4AF37, #F0D060); color: #000; font-weight: bold; padding: 14px 32px; border-radius: 12px; text-decoration: none; font-size: 15px;">
          Abrir meu portal →
        </a>
      </div>
    </div>
    <p style="color: #555; font-size: 11px; text-align: center; margin-top: 24px;">
      © ${new Date().getFullYear()} Marple · Este e-mail foi enviado a pedido do escritório responsável pelo seu caso.
    </p>
  </div>
</body>
</html>`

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
