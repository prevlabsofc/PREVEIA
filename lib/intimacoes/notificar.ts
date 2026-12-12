/**
 * Notificações de intimação — app (notifications) + e-mail (Resend).
 */

import { Resend } from 'resend'
import type { SupabaseClient } from '@supabase/supabase-js'
import { criarNotificacoes, NOTIF_TIPO } from '@/lib/notifications'
import { logResendError, RESEND_REPLY_TO, resendFromEmail } from '@/lib/resend-from'

export async function notificarIntimacaoNova(
  db: SupabaseClient,
  opts: {
    lawyerId: string
    officeId?: string | null
    prazoId: string
    titulo: string
    corpo: string
    email?: string | null
    dataPrazo: string
    processo: string
    semVinculo: boolean
  },
): Promise<{ app: number; email: boolean }> {
  const link = `/prazos?foco=${opts.prazoId}`
  const app = await criarNotificacoes(db, {
    userIds: [opts.lawyerId],
    titulo: opts.titulo,
    tipo: NOTIF_TIPO.intimacaoNova,
    corpo: opts.corpo,
    link,
    officeId: opts.officeId ?? null,
    refId: opts.prazoId,
    categoria: 'tarefas',
    meta: {
      prazo_id: opts.prazoId,
      processo: opts.processo,
      sem_vinculo: opts.semVinculo,
    },
  })

  let emailOk = false
  const to = (opts.email || '').trim()
  const key = process.env.RESEND_API_KEY
  if (to && key) {
    try {
      const resend = new Resend(key)
      const { error } = await resend.emails.send({
        from: resendFromEmail(),
        replyTo: RESEND_REPLY_TO,
        to,
        subject: opts.titulo,
        html: `
          <p>${escapeHtml(opts.corpo)}</p>
          <p><strong>Processo:</strong> ${escapeHtml(opts.processo || '—')}</p>
          <p><strong>Vencimento sugerido:</strong> ${escapeHtml(opts.dataPrazo)}</p>
          ${opts.semVinculo ? '<p><em>Sem vínculo automático com cliente — confirme e associe na tela de Prazos.</em></p>' : ''}
          <p><a href="${escapeHtml(absoluteAppUrl(link))}">Abrir no Marple</a></p>
        `,
        tags: [
          { name: 'tipo', value: 'intimacao_nova' },
          { name: 'prazo', value: opts.prazoId.slice(0, 36) },
        ],
      })
      if (error) logResendError('intimacao-nova', error)
      else emailOk = true
    } catch (e) {
      console.warn('[intimacoes/notificar] e-mail:', e instanceof Error ? e.message : e)
    }
  }

  return { app, email: emailOk }
}

export async function notificarLembretePrazo(
  db: SupabaseClient,
  opts: {
    lawyerId: string
    officeId?: string | null
    prazoId: string
    titulo: string
    corpo: string
    email?: string | null
    diasAntes: number
    dataPrazo: string
  },
): Promise<{ app: number; email: boolean }> {
  const link = `/prazos?foco=${opts.prazoId}`
  const app = await criarNotificacoes(db, {
    userIds: [opts.lawyerId],
    titulo: opts.titulo,
    tipo: NOTIF_TIPO.intimacaoLembrete,
    corpo: opts.corpo,
    link,
    officeId: opts.officeId ?? null,
    refId: opts.prazoId,
    categoria: 'tarefas',
    meta: { prazo_id: opts.prazoId, dias_antes: opts.diasAntes },
  })

  let emailOk = false
  const to = (opts.email || '').trim()
  const key = process.env.RESEND_API_KEY
  if (to && key) {
    try {
      const resend = new Resend(key)
      const { error } = await resend.emails.send({
        from: resendFromEmail(),
        replyTo: RESEND_REPLY_TO,
        to,
        subject: opts.titulo,
        html: `
          <p>${escapeHtml(opts.corpo)}</p>
          <p><strong>Vencimento:</strong> ${escapeHtml(opts.dataPrazo)}</p>
          <p><a href="${escapeHtml(absoluteAppUrl(link))}">Abrir no Marple</a></p>
        `,
        tags: [
          { name: 'tipo', value: 'intimacao_lembrete' },
          { name: 'dias_antes', value: String(opts.diasAntes) },
        ],
      })
      if (error) logResendError('intimacao-lembrete', error)
      else emailOk = true
    } catch (e) {
      console.warn('[intimacoes/lembrete] e-mail:', e instanceof Error ? e.message : e)
    }
  }

  return { app, email: emailOk }
}

function absoluteAppUrl(path: string): string {
  const base =
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    'https://marple.com.br'
  return `${base.replace(/\/$/, '')}${path.startsWith('/') ? path : `/${path}`}`
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
