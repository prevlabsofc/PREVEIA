
import { normalizeAdminSupabaseError, isUnregisteredApiKeyError, supabaseAdmin } from '@/lib/supabase/admin'
import { Resend } from 'resend'
import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import { carregarPermissoesUsuario, usuarioPode } from '@/lib/permissions/office-roles'
import {
  expiresAtForLinkInvite,
  generateInviteCode,
  invitePublicPath,
  invitePublicUrl,
} from '@/lib/office-invites'
import { criarNotificacoes } from '@/lib/notifications'
import { logResendError, RESEND_REPLY_TO, resendFromEmail } from '@/lib/resend-from'
import { checarLimiteUsuariosConvite } from '@/lib/planos/limite-usuarios-escritorio'

export const runtime = 'nodejs'

function jsonErro(erro: string, status: number, extra?: Record<string, unknown>) {
  return Response.json({ erro, error: erro, ...extra }, { status })
}

export async function POST(req: Request) {
  try {
    const sessao = await sessaoDaRequisicao(req)
    if (!sessao) return jsonErro('Não autenticado', 401)

    let body: Record<string, unknown>
    try {
      body = (await req.json()) as Record<string, unknown>
    } catch {
      return jsonErro('Corpo da requisição inválido', 400)
    }
    const officeId = String(body.officeId || '')
    const tipo = body.tipo === 'email' ? 'email' : 'link'
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : null
    const roleId = body.roleId ? String(body.roleId) : null
    const revogarId =
      (body.reenviarDe ? String(body.reenviarDe) : null) ||
      (body.regenerarDe ? String(body.regenerarDe) : null)

    if (!officeId) return jsonErro('officeId obrigatório', 400)
    if (tipo === 'email' && (!email || !email.includes('@'))) {
      return jsonErro('E-mail inválido', 400)
    }

    const perms = await carregarPermissoesUsuario(
      sessao.supabase,
      sessao.user.id,
      officeId,
    )
    if (perms.officeId !== officeId || !usuarioPode(perms, 'invite_members')) {
      return jsonErro('Sem permissão para convidar', 403)
    }

    const admin = supabaseAdmin

    const { data: meLawyer } = await admin
      .from('lawyers')
      .select('is_super_admin')
      .eq('id', sessao.user.id)
      .maybeSingle()

    const limiteAssentos = await checarLimiteUsuariosConvite(admin, officeId, {
      excluirInviteId: revogarId,
      isSuperAdmin: Boolean(meLawyer?.is_super_admin),
    })
    if (!limiteAssentos.ok) {
      const msg = limiteAssentos.message || 'Limite de usuários do plano atingido'
      return jsonErro(
        msg,
        403,
        {
          codigo: limiteAssentos.codigo,
          message: limiteAssentos.message,
          usados: limiteAssentos.usados,
          limite: limiteAssentos.limite,
          plan: limiteAssentos.plan,
          planNome: limiteAssentos.planNome,
          upgradePara: limiteAssentos.upgradePara,
          upgradeNome: limiteAssentos.upgradeNome,
          upgradeUrl:
            limiteAssentos.upgradePara === 'plus'
              ? '/checkout/plus?ciclo=mensal'
              : '/assinatura',
        },
      )
    }

    if (revogarId) {
      const { error: revErr } = await admin
        .from('office_invites')
        .update({ status: 'revogado', revoked_at: new Date().toISOString() })
        .eq('code', revogarId)
        .eq('office_id', officeId)
      if (revErr) {
        console.error('[convites/enviar] falha ao revogar anterior:', revErr.message)
      }
    }

    const code = generateInviteCode(10)
    // Link: 10 min. E-mail: null (trigger também força isso).
    const expiresAt = tipo === 'link' ? expiresAtForLinkInvite() : null
    const { data: invite, error } = await admin
      .from('office_invites')
      .insert({
        office_id: officeId,
        code,
        created_by: sessao.user.id,
        email: tipo === 'email' ? email : null,
        role_id: roleId,
        invite_type: tipo,
        status: 'pendente',
        used: false,
        expires_at: expiresAt,
      })
      .select('code, expires_at, email, invite_type')
      .single()

    if (error || !invite) {
      const normalized = normalizeAdminSupabaseError(error || 'Falha ao criar convite')
      console.error('[convites/enviar] falha Supabase ao criar convite:', normalized.message)
      return jsonErro(normalized.message, 503, {
        codigo: isUnregisteredApiKeyError(error)
          ? 'supabase_admin_key_invalid'
          : 'convite_falhou',
      })
    }

    const link = invitePublicUrl(invite.code)

    const { data: office } = await admin.from('offices').select('nome').eq('id', officeId).maybeSingle()
    const escritorio = office?.nome || 'escritório'

    // Quem já tem conta: sininho/pop-up mesmo se o e-mail falhar
    let notificadoUsuarioExistente = false
    if (tipo === 'email' && email) {
      const { data: lawyerExistente } = await admin
        .from('lawyers')
        .select('id, name')
        .ilike('email', email)
        .maybeSingle()

      if (lawyerExistente?.id && lawyerExistente.id !== sessao.user.id) {
        try {
          await criarNotificacoes(admin, {
            userIds: [lawyerExistente.id],
            titulo: `Convite para ${escritorio}`,
            tipo: 'office_invite' as const,
            corpo: `Você foi convidado(a) a entrar no escritório ${escritorio} no Marple.`,
            link: invitePublicPath(invite.code),
            officeId,
            atorId: sessao.user.id,
            refId: invite.code,
            categoria: 'sistema',
            meta: { invite_code: invite.code, code: invite.code },
          })
          notificadoUsuarioExistente = true
        } catch (e) {
          console.error(
            '[convites/enviar] falha ao notificar usuário existente:',
            e instanceof Error ? e.message : e
          )
        }
      }
    }

    let emailEnviado = false
    let emailAviso: string | null = null

    if (tipo === 'email' && email) {
      const resendKey = process.env.RESEND_API_KEY
      if (!resendKey) {
        emailAviso = 'RESEND_API_KEY não configurada'
        console.error('[convites/enviar]', emailAviso)
      } else {
        try {
          const resend = new Resend(resendKey)
          const from = resendFromEmail()
          const { error: sendErr } = await resend.emails.send({
            from,
            replyTo: RESEND_REPLY_TO,
            to: email,
            subject: `Convite para o ${escritorio} no Marple`,
            html: `
          <!DOCTYPE html>
          <html><body style="font-family: Georgia, serif; background:#0A0A0A; color:#fff; margin:0; padding:40px 20px;">
            <div style="max-width:560px;margin:0 auto;">
              <h1 style="font-size:28px;margin:0 0 8px;"><span style="color:#fff;">Mar</span><span style="color:#D4AF37;">ple</span></h1>
              <div style="background:rgba(255,255,255,0.04);border:1px solid rgba(212,175,55,0.2);border-radius:16px;padding:28px;margin-top:24px;">
                <p style="color:#ccc;line-height:1.7;">Você foi convidado(a) a entrar no escritório <strong style="color:#D4AF37;">${escritorio}</strong>.</p>
                <p style="color:#888;font-size:13px;">Este convite é válido até ser aceito ou revogado.</p>
                <div style="text-align:center;margin-top:28px;">
                  <a href="${link}" style="display:inline-block;background:linear-gradient(135deg,#D4AF37,#F0D060);color:#000;font-weight:bold;padding:14px 32px;border-radius:12px;text-decoration:none;">Aceitar convite →</a>
                </div>
              </div>
            </div>
          </body></html>
        `,
          })
          if (sendErr) {
            console.error('[convites/enviar] erro Resend:', sendErr)
            const erro = logResendError('convites/enviar', sendErr)
            const codigo =
              typeof sendErr === 'object' && sendErr && 'name' in sendErr
                ? String((sendErr as { name?: string }).name || 'resend_error')
                : 'resend_error'
            return Response.json({ erro, codigo }, { status: 502 })
          }
          emailEnviado = true
        } catch (e) {
          console.error('[convites/enviar] erro Resend:', e)
          const erro = logResendError('convites/enviar', e)
          return Response.json({ erro, codigo: 'resend_error' }, { status: 502 })
        }
      }
    }

    const { trackServerEvent } = await import('@/lib/analytics/server')
    trackServerEvent(sessao.user.id, 'convite_enviado', {
      tipo: tipo === 'email' ? 'email' : 'link',
    })

    if (tipo === 'email' && emailAviso) {
      const extra = notificadoUsuarioExistente
        ? ' O convite também aparece no sininho de quem já tem conta.'
        : ''
      return Response.json({
        ok: true,
        id: invite.code,
        code: invite.code,
        link,
        expires_at: invite.expires_at,
        email_enviado: false,
        aviso: `Convite criado, mas o e-mail não foi enviado: ${emailAviso}.${extra}`.trim(),
      })
    }

    return Response.json({
      ok: true,
      id: invite.code,
      code: invite.code,
      link,
      expires_at: invite.expires_at,
      email_enviado: tipo === 'email' ? emailEnviado : undefined,
    })
  } catch (e: unknown) {
    const err = normalizeAdminSupabaseError(e)
    console.error('[convites/enviar] erro interno:', err.message)
    const { captureException } = await import('@/lib/monitoring/sentry')
    captureException(e, { tags: { rota: 'convites_enviar' } })
    const status =
      err.name === 'SupabaseAdminConfigError' ||
      err.name === 'SupabaseAdminKeyError'
        ? 503
        : 500
    return jsonErro(
      err.message,
      status,
      {
        codigo:
          'codigo' in err && typeof (err as { codigo?: string }).codigo === 'string'
            ? (err as { codigo: string }).codigo
            : 'erro_interno',
      },
    )
  }
}
