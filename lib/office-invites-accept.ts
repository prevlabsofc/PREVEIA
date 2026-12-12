/**
 * Aceite/recusa de convite de escritório (server-side, service role).
 * Multi-membership + notificação ao convidador.
 * Limite de assentos é checado só na geração do convite — convite válido sempre pode ser aceito.
 * O plano efetivo é o do escritório (obterPlanoEfetivo), não o da conta que entra.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { criarNotificacoes, NOTIF_TIPO } from '@/lib/notifications'

export type AceitarConviteResultado =
  | {
      ok: true
      office_id: string
      office_nome: string
      role: string
      ja_membro: boolean
    }
  | {
      ok: false
      erro: string
      codigo:
        | 'nao_autenticado'
        | 'invalido'
        | 'expirado'
        | 'usado'
        | 'revogado'
        | 'email_mismatch'
        | 'precisa_confirmar_multi'
        | 'falha'
      escritorio_atual?: string | null
      escritorio_novo?: string | null
      email_convite?: string | null
    }

function mapRoleFromNome(roleNome: string | null | undefined): string {
  const n = (roleNome || '').toLowerCase()
  if (n.includes('ceo') || n.includes('dono')) return 'dono'
  if (n.includes('gestor')) return 'gestor'
  return 'advogado'
}

/** Escritório “individual”: o usuário é owner e está sozinho (ou autonomo). */
async function ehEscritorioIndividual(
  admin: SupabaseClient,
  officeId: string,
  userId: string,
): Promise<boolean> {
  const { data: office } = await admin
    .from('offices')
    .select('id, owner_id, tipo_atuacao')
    .eq('id', officeId)
    .maybeSingle()
  if (!office) return true
  if ((office.owner_id as string | null) !== userId) return false
  const { count } = await admin
    .from('office_members')
    .select('lawyer_id', { count: 'exact', head: true })
    .eq('office_id', officeId)
  if ((count || 0) <= 1) return true
  const tipo = String((office as { tipo_atuacao?: string | null }).tipo_atuacao || '')
  return tipo === 'autonomo'
}

/**
 * Se office_id estiver vazio ou apontar para o escritório individual do usuário,
 * atualiza para o escritório do convite.
 */
async function sincronizarOfficeAtivoAposConvite(
  admin: SupabaseClient,
  userId: string,
  inviteOfficeId: string,
  officeRole: string,
): Promise<void> {
  const { data: lawyer } = await admin
    .from('lawyers')
    .select('id, office_id')
    .eq('id', userId)
    .maybeSingle()
  if (!lawyer) return

  const atual = (lawyer.office_id as string | null) || null
  if (atual === inviteOfficeId) return
  let deveAtualizar = !atual
  if (!deveAtualizar && atual) {
    deveAtualizar = await ehEscritorioIndividual(admin, atual, userId)
  }
  if (!deveAtualizar) return

  await admin
    .from('lawyers')
    .update({
      office_id: inviteOfficeId,
      office_role: officeRole,
    })
    .eq('id', userId)
}

export async function aceitarConviteEscritorio(
  admin: SupabaseClient,
  opts: {
    userId: string
    userEmail: string | null | undefined
    code: string
    /** Se true, não pede confirmação quando já está em outro escritório. */
    confirmarMulti?: boolean
  },
): Promise<AceitarConviteResultado> {
  const code = opts.code.trim()
  if (!opts.userId) {
    return { ok: false, erro: 'Não autenticado', codigo: 'nao_autenticado' }
  }
  if (!code) {
    return { ok: false, erro: 'Código inválido', codigo: 'invalido' }
  }

  const { data: invite } = await admin
    .from('office_invites')
    .select('*')
    .eq('code', code)
    .maybeSingle()

  if (!invite) {
    return { ok: false, erro: 'Convite inválido', codigo: 'invalido' }
  }
  if (invite.status === 'revogado' || invite.revoked_at) {
    return { ok: false, erro: 'Convite revogado', codigo: 'revogado' }
  }
  if (invite.used || invite.status === 'aceito') {
    return { ok: false, erro: 'Convite já utilizado', codigo: 'usado' }
  }
  if (invite.expires_at && new Date(invite.expires_at).getTime() < Date.now()) {
    await admin.from('office_invites').update({ status: 'expirado' }).eq('id', invite.id)
    return { ok: false, erro: 'Convite expirado', codigo: 'expirado' }
  }

  // Convite por e-mail: só a conta destinatária pode aceitar.
  if (invite.invite_type === 'email' && invite.email) {
    const esperado = String(invite.email).trim().toLowerCase()
    const atual = (opts.userEmail || '').trim().toLowerCase()
    if (!atual || atual !== esperado) {
      return {
        ok: false,
        erro: `Este convite foi enviado para ${esperado}. Entre com essa conta ou peça um novo convite.`,
        codigo: 'email_mismatch',
        email_convite: esperado,
      }
    }
  }

  const { data: office } = await admin
    .from('offices')
    .select('id, nome, owner_id')
    .eq('id', invite.office_id)
    .maybeSingle()
  const officeNome = office?.nome?.trim() || 'escritório'

  // Já membro deste escritório?
  const { data: jaMembro } = await admin
    .from('office_members')
    .select('office_id')
    .eq('office_id', invite.office_id)
    .eq('lawyer_id', opts.userId)
    .maybeSingle()

  if (jaMembro) {
    await sincronizarOfficeAtivoAposConvite(admin, opts.userId, invite.office_id, 'member')
    await admin
      .from('office_invites')
      .update({
        used: true,
        status: 'aceito',
        accepted_at: new Date().toISOString(),
        accepted_by: opts.userId,
      })
      .eq('id', invite.id)
    return {
      ok: true,
      office_id: invite.office_id,
      office_nome: officeNome,
      role: 'advogado',
      ja_membro: true,
    }
  }

  // Outros escritórios → confirmar multi
  const { data: outros } = await admin
    .from('office_members')
    .select('office_id')
    .eq('lawyer_id', opts.userId)
    .neq('office_id', invite.office_id)

  const outrosIds = (outros || []).map((m) => m.office_id as string).filter(Boolean)
  if (outrosIds.length > 0 && !opts.confirmarMulti) {
    let nomeAtual: string | null = null
    const { data: offAtual } = await admin
      .from('offices')
      .select('nome')
      .eq('id', outrosIds[0]!)
      .maybeSingle()
    nomeAtual = offAtual?.nome?.trim() || null
    return {
      ok: false,
      erro: `Você já está em ${nomeAtual || 'outro escritório'}. Entrar também em ${officeNome}?`,
      codigo: 'precisa_confirmar_multi',
      escritorio_atual: nomeAtual,
      escritorio_novo: officeNome,
    }
  }

  let roleId = (invite.role_id as string | null) || null
  let roleNome: string | null = null
  if (roleId) {
    const { data: roleRow } = await admin
      .from('office_roles')
      .select('nome')
      .eq('id', roleId)
      .maybeSingle()
    roleNome = roleRow?.nome || null
  } else {
    const { data: roleRow } = await admin
      .from('office_roles')
      .select('id, nome')
      .eq('office_id', invite.office_id)
      .ilike('nome', 'advogado')
      .limit(1)
      .maybeSingle()
    roleId = roleRow?.id || null
    roleNome = roleRow?.nome || 'Advogado'
  }

  // "CEO / Dono" só para offices.owner_id — convite nunca promove a dono.
  let role = mapRoleFromNome(roleNome)
  if (role === 'dono' && office?.owner_id !== opts.userId) {
    role = 'advogado'
    const { data: advRole } = await admin
      .from('office_roles')
      .select('id, nome')
      .eq('office_id', invite.office_id)
      .ilike('nome', 'advogado')
      .limit(1)
      .maybeSingle()
    if (advRole?.id) {
      roleId = advRole.id
      roleNome = advRole.nome || 'Advogado'
    }
  }

  const officeRoleLegado = role === 'gestor' ? 'owner' : 'member'

  // Garante perfil lawyers (ex.: 1º login Google ainda sem row).
  const { data: lawyer } = await admin
    .from('lawyers')
    .select('id, name, email, office_id')
    .eq('id', opts.userId)
    .maybeSingle()

  if (!lawyer) {
    const email = (opts.userEmail || '').trim()
    await admin.from('lawyers').insert({
      id: opts.userId,
      name: email ? email.split('@')[0] : 'Advogado',
      email,
      plan: 'trial',
      role: 'lawyer',
      trial_expires_at: new Date(Date.now() + 7 * 86400000).toISOString(),
      docs_limit: 5,
      docs_trial_used: 0,
      onboarding_done: true,
      office_id: invite.office_id,
      office_role: officeRoleLegado,
    })
  }

  const { error: memErr } = await admin.from('office_members').upsert(
    {
      office_id: invite.office_id,
      lawyer_id: opts.userId,
      role,
      role_id: roleId,
    },
    { onConflict: 'office_id,lawyer_id' },
  )
  if (memErr) {
    return { ok: false, erro: memErr.message, codigo: 'falha' }
  }

  if (lawyer) {
    await sincronizarOfficeAtivoAposConvite(
      admin,
      opts.userId,
      invite.office_id,
      officeRoleLegado,
    )
  }

  await admin
    .from('office_invites')
    .update({
      used: true,
      status: 'aceito',
      accepted_at: new Date().toISOString(),
      accepted_by: opts.userId,
    })
    .eq('id', invite.id)

  const { data: me } = await admin
    .from('lawyers')
    .select('name, email')
    .eq('id', opts.userId)
    .maybeSingle()
  const nomeMembro =
    me?.name?.trim() || me?.email?.trim() || opts.userEmail?.trim() || 'Novo membro'

  let ownerId = (office?.owner_id as string | null) || null
  if (!ownerId) {
    const { data: ownerMem } = await admin
      .from('office_members')
      .select('lawyer_id')
      .eq('office_id', invite.office_id)
      .in('role', ['dono', 'owner'])
      .limit(1)
      .maybeSingle()
    ownerId = ownerMem?.lawyer_id || (invite.created_by as string | null)
  }

  const notificados = new Set<string>()
  if (ownerId && ownerId !== opts.userId) {
    notificados.add(ownerId)
  }
  if (invite.created_by && invite.created_by !== opts.userId) {
    notificados.add(invite.created_by as string)
  }

  if (notificados.size > 0) {
    try {
      await criarNotificacoes(admin, {
        userIds: [...notificados],
        titulo: `${nomeMembro} entrou no escritório`,
        tipo: NOTIF_TIPO.inviteAccepted,
        corpo: `Entrou no ${officeNome}`,
        link: '/equipe',
        officeId: invite.office_id,
        atorId: opts.userId,
        refId: invite.id,
        categoria: 'sistema',
        meta: { event: 'invite_accepted', invite_id: invite.id },
      })
    } catch (e) {
      console.error('[aceitarConvite] notificação:', e)
    }
  }

  return {
    ok: true,
    office_id: invite.office_id,
    office_nome: officeNome,
    role,
    ja_membro: false,
  }
}

export async function recusarConviteEscritorio(
  admin: SupabaseClient,
  opts: { userId: string; userEmail: string | null | undefined; code: string },
): Promise<{ ok: true } | { ok: false; erro: string; codigo: string }> {
  const code = opts.code.trim()
  if (!opts.userId) return { ok: false, erro: 'Não autenticado', codigo: 'nao_autenticado' }
  if (!code) return { ok: false, erro: 'Código inválido', codigo: 'invalido' }

  const { data: invite } = await admin
    .from('office_invites')
    .select('*')
    .eq('code', code)
    .maybeSingle()

  if (!invite) return { ok: false, erro: 'Convite inválido', codigo: 'invalido' }
  if (invite.used || invite.status === 'aceito') {
    return { ok: false, erro: 'Convite já utilizado', codigo: 'usado' }
  }
  if (invite.status !== 'pendente') {
    return { ok: false, erro: 'Convite indisponível', codigo: 'invalido' }
  }

  // Só o destinatário (e-mail) ou qualquer um em convite por link autenticado.
  if (invite.invite_type === 'email' && invite.email) {
    const esperado = String(invite.email).trim().toLowerCase()
    const atual = (opts.userEmail || '').trim().toLowerCase()
    if (!atual || atual !== esperado) {
      return { ok: false, erro: 'Este convite não é para a sua conta.', codigo: 'email_mismatch' }
    }
  }

  await admin
    .from('office_invites')
    .update({
      status: 'revogado',
      revoked_at: new Date().toISOString(),
    })
    .eq('id', invite.id)

  return { ok: true }
}
