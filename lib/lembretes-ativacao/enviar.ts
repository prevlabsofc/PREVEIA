import { Resend } from 'resend'
import type { SupabaseClient } from '@supabase/supabase-js'
import { logResendError, resendFromEmail } from '@/lib/resend-from'
import { htmlLembreteAtivacao, primeiroNomeDe } from './template'
import type { LembreteCandidato } from './tipos'

export async function enviarLembrete(
  db: SupabaseClient,
  cand: LembreteCandidato
): Promise<{ ok: true; resendId: string | null } | { ok: false; erro: string }> {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) return { ok: false, erro: 'RESEND_API_KEY ausente' }

  const html = htmlLembreteAtivacao({
    userId: cand.userId,
    primeiroNome: primeiroNomeDe(cand.nome, cand.email),
    titulo: cand.subject,
    paragrafos: cand.paragrafos,
    lista: cand.lista,
    ctaHref: cand.ctaHref,
    ctaLabel: cand.ctaLabel,
  })

  const resend = new Resend(apiKey)
  const { data, error } = await resend.emails.send({
    from: resendFromEmail(process.env.RESEND_FROM_LEMBRETES || 'Marple <contato@marple.com.br>'),
    to: cand.email,
    subject: cand.subject,
    html,
    tags: [
      { name: 'lembrete_tipo', value: cand.tipo },
      { name: 'lembrete_etapa', value: String(cand.etapa) },
      { name: 'lembrete_user', value: cand.userId },
    ],
  })

  if (error) return { ok: false, erro: logResendError('lembretes-ativacao', error) }

  const resendId = data?.id || null
  const { error: insErr } = await db.from('email_lembretes').insert({
    user_id: cand.userId,
    tipo: cand.tipo,
    etapa: cand.etapa,
    enviado_em: new Date().toISOString(),
    resend_email_id: resendId,
  })

  if (insErr) {
    // 23505 = já enviado (corrida) — trata como ok
    if (insErr.code === '23505') {
      return { ok: true, resendId }
    }
    return { ok: false, erro: insErr.message }
  }

  return { ok: true, resendId }
}
