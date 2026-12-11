import { createClient } from '@supabase/supabase-js'
import { Resend } from 'resend'
import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import { carregarPermissoesUsuario, usuarioPode } from '@/lib/permissions/office-roles'

export const runtime = 'nodejs'

const DEFAULT_VALIDADE_HOURS = 24 * 7

function codigoConvite(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6))
  return Array.from(bytes, (b) => b.toString(36).toUpperCase())
    .join('')
    .slice(0, 10)
}

export async function POST(req: Request) {
  try {
    const sessao = await sessaoDaRequisicao(req)
    if (!sessao) return Response.json({ error: 'Não autenticado' }, { status: 401 })

    const body = await req.json()
    const officeId = String(body.officeId || '')
    const tipo = body.tipo === 'email' ? 'email' : 'link'
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : null
    const roleId = body.roleId ? String(body.roleId) : null
    const validadeHours = Number(body.validadeHours) > 0 ? Number(body.validadeHours) : DEFAULT_VALIDADE_HOURS
    const reenviarDe = body.reenviarDe ? String(body.reenviarDe) : null

    if (!officeId) return Response.json({ error: 'officeId obrigatório' }, { status: 400 })
    if (tipo === 'email' && (!email || !email.includes('@'))) {
      return Response.json({ error: 'E-mail inválido' }, { status: 400 })
    }

    const perms = await carregarPermissoesUsuario(sessao.supabase, sessao.user.id)
    if (perms.officeId !== officeId || !usuarioPode(perms, 'invite_members')) {
      return Response.json({ error: 'Sem permissão para convidar' }, { status: 403 })
    }

    const admin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
    )

    if (reenviarDe) {
      await admin
        .from('office_invites')
        .update({ status: 'revogado', revoked_at: new Date().toISOString() })
        .eq('id', reenviarDe)
        .eq('office_id', officeId)
    }

    const code = codigoConvite()
    const expiresAt = new Date(Date.now() + validadeHours * 3600000).toISOString()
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
      .select('id, code, expires_at')
      .single()

    if (error || !invite) {
      return Response.json({ error: error?.message || 'Falha ao criar convite' }, { status: 500 })
    }

    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || '').replace(/\/$/, '') || 'https://marple.com.br'
    const link = `${appUrl}/registro?convite=${invite.code}`

    const { data: office } = await admin.from('offices').select('nome').eq('id', officeId).maybeSingle()
    const escritorio = office?.nome || 'escritório'

    if (tipo === 'email' && email) {
      const resendKey = process.env.RESEND_API_KEY
      if (!resendKey) {
        return Response.json({ error: 'RESEND_API_KEY não configurada' }, { status: 500 })
      }
      const resend = new Resend(resendKey)
      await resend.emails.send({
        from: process.env.RESEND_FROM_EMAIL || 'noreply@marple.com.br',
        to: email,
        subject: `Convite para o ${escritorio} no Marple`,
        html: `
          <!DOCTYPE html>
          <html><body style="font-family: Georgia, serif; background:#0A0A0A; color:#fff; margin:0; padding:40px 20px;">
            <div style="max-width:560px;margin:0 auto;">
              <h1 style="font-size:28px;margin:0 0 8px;"><span style="color:#fff;">Mar</span><span style="color:#D4AF37;">ple</span></h1>
              <div style="background:rgba(255,255,255,0.04);border:1px solid rgba(212,175,55,0.2);border-radius:16px;padding:28px;margin-top:24px;">
                <p style="color:#ccc;line-height:1.7;">Você foi convidado(a) a entrar no escritório <strong style="color:#D4AF37;">${escritorio}</strong>.</p>
                <p style="color:#888;font-size:13px;">Este convite expira em ${validadeHours >= 24 ? `${Math.round(validadeHours / 24)} dia(s)` : `${validadeHours}h`}.</p>
                <div style="text-align:center;margin-top:28px;">
                  <a href="${link}" style="display:inline-block;background:linear-gradient(135deg,#D4AF37,#F0D060);color:#000;font-weight:bold;padding:14px 32px;border-radius:12px;text-decoration:none;">Aceitar convite →</a>
                </div>
              </div>
            </div>
          </body></html>
        `,
      })
    }

    return Response.json({
      ok: true,
      id: invite.id,
      code: invite.code,
      link,
      expires_at: invite.expires_at,
    })
  } catch (e: unknown) {
    return Response.json(
      { error: e instanceof Error ? e.message : 'Erro interno' },
      { status: 500 },
    )
  }
}
