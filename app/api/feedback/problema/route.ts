import { Resend } from 'resend'
import { createServerComponentClient } from '@/lib/supabase/server'
import { logResendError, RESEND_REPLY_TO, resendFromEmail } from '@/lib/resend-from'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function adminEmail(): string {
  return (
    process.env.RESEND_ADMIN_EMAIL?.trim() ||
    process.env.SUPER_ADMIN_EMAIL?.trim() ||
    ''
  )
}

/**
 * POST — cria relato de problema + e-mail ao admin (Resend).
 */
export async function POST(req: Request) {
  const supabase = await createServerComponentClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  const body = (await req.json().catch(() => ({}))) as {
    descricao?: string
    pagina_atual?: string | null
    navegador?: string | null
    screenshot_data?: string | null
    console_erros?: unknown
    office_id?: string | null
  }

  const descricao = String(body.descricao || '').trim()
  if (!descricao || descricao.length < 5) {
    return Response.json(
      { error: 'Descreva o problema com pelo menos algumas palavras.' },
      { status: 400 },
    )
  }

  let officeId = body.office_id || null
  if (!officeId) {
    const { data: lawyer } = await supabase
      .from('lawyers')
      .select('office_id, name, email')
      .eq('id', user.id)
      .maybeSingle()
    officeId = lawyer?.office_id || null
  }

  const { data: lawyerRow } = await supabase
    .from('lawyers')
    .select('name, email, office_id')
    .eq('id', user.id)
    .maybeSingle()

  const screenshot =
    typeof body.screenshot_data === 'string' && body.screenshot_data.startsWith('data:image')
      ? body.screenshot_data.slice(0, 2_000_000)
      : null

  const consoleErros = Array.isArray(body.console_erros)
    ? body.console_erros.slice(0, 30)
    : []

  const insert = {
    lawyer_id: user.id,
    office_id: officeId || lawyerRow?.office_id || null,
    descricao: descricao.slice(0, 8000),
    pagina_atual: body.pagina_atual ? String(body.pagina_atual).slice(0, 2000) : null,
    navegador: body.navegador ? String(body.navegador).slice(0, 1000) : null,
    screenshot_data: screenshot,
    console_erros: consoleErros,
    meta: {},
    status: 'aberto',
  }

  const { data, error } = await supabase
    .from('feedback_problemas')
    .insert(insert)
    .select('id, created_at')
    .maybeSingle()

  if (error) {
    return Response.json({ error: error.message }, { status: 500 })
  }

  const to = adminEmail()
  const key = process.env.RESEND_API_KEY
  if (to && key) {
    try {
      const resend = new Resend(key)
      const nome = lawyerRow?.name || user.email || user.id
      const email = lawyerRow?.email || user.email || ''
      await resend.emails.send({
        from: resendFromEmail(),
        to,
        replyTo: RESEND_REPLY_TO,
        subject: `[Marple] Novo relato de problema — ${nome}`,
        html: `
          <p><strong>Advogado:</strong> ${escapeHtml(String(nome))} (${escapeHtml(String(email))})</p>
          <p><strong>Página:</strong> ${escapeHtml(String(body.pagina_atual || '—'))}</p>
          <p><strong>Descrição:</strong></p>
          <pre style="white-space:pre-wrap;font-family:sans-serif">${escapeHtml(descricao)}</pre>
          <p><a href="${process.env.NEXT_PUBLIC_APP_URL || 'https://marple.com.br'}/admin">Abrir admin</a></p>
        `,
      })
    } catch (e) {
      logResendError('feedback/problema', e)
    }
  }

  return Response.json({ ok: true, id: data?.id })
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
