/**
 * Retenção pós-cancelamento / bloqueio (T-04).
 * Integra-se ao cron diário de retenção LGPD — não cria cron separado.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { asRows } from '@/lib/supabase/as-db-patch'
import { criarNotificacoes, NOTIF_TIPO } from '@/lib/notifications'
import { apagarDadosCliente } from '@/lib/lgpd/exclusao'
import { appBaseUrl } from '@/lib/pagamentos/constantes'
import { lerMetadata } from '@/lib/pagamentos/assinatura-tipos'
import {
  DIAS_BLOQUEIO_ANTES_RETENCAO,
  DIAS_RETENCAO_POS_CANCELAMENTO,
  RETENCAO_CANCELAMENTO_AVISO_D1,
  RETENCAO_CANCELAMENTO_AVISO_D7,
  BUCKET_EXPORTACOES,
} from '@/lib/exportacao/constantes'
import { BUCKET_MODELOS_PESSOAIS } from '@/lib/modelos-pessoais/tipos'

export type ResultadoRetencaoCancelamento = {
  agendados: number
  avisosD7: number
  avisosD1: number
  excluidos: number
  reativados: number
  falhas: string[]
  migrationPendente?: boolean
}

type OfficeRetencao = {
  id: string
  nome: string | null
  owner_id: string | null
  retencao_cancelamento_inicio: string | null
  exclusao_programada_em: string | null
  retencao_aviso_d7_em: string | null
  retencao_aviso_d1_em: string | null
}

type AssinaturaMini = {
  id: string
  office_id: string | null
  lawyer_id: string | null
  status: string | null
  acesso_bloqueado_em: string | null
  current_period_end: string | null
  metadata: import('@/lib/supabase/database.types').Json | null
}

function addDays(isoOrDate: string | Date, days: number): Date {
  const d = new Date(isoOrDate)
  d.setUTCDate(d.getUTCDate() + days)
  return d
}

function diasEntre(a: Date, b: Date): number {
  return Math.ceil((b.getTime() - a.getTime()) / (24 * 60 * 60 * 1000))
}

function diasDesde(iso: string | null, agora: Date): number | null {
  if (!iso) return null
  return Math.floor((agora.getTime() - new Date(iso).getTime()) / (24 * 60 * 60 * 1000))
}

/** Assinatura que dispara retenção (cancelada efetiva ou bloqueada há X dias). */
export function assinaturaDisparaRetencao(
  sub: AssinaturaMini,
  agora = new Date(),
): boolean {
  const st = String(sub.status || '').toLowerCase()
  if (st === 'cancelada' || st === 'canceled' || st === 'expirada') return true

  if (st === 'past_due') {
    const dias = diasDesde(sub.acesso_bloqueado_em, agora)
    if (dias != null && dias >= DIAS_BLOQUEIO_ANTES_RETENCAO) return true
  }

  const meta = lerMetadata(sub.metadata)
  if (
    meta.cancel_at_period_end &&
    sub.current_period_end &&
    new Date(sub.current_period_end).getTime() < agora.getTime()
  ) {
    return true
  }

  return false
}

export function assinaturaAtivaDeNovo(sub: AssinaturaMini | null): boolean {
  if (!sub) return false
  const st = String(sub.status || '').toLowerCase()
  if (st !== 'ativa' && st !== 'trialing') return false
  const meta = lerMetadata(sub.metadata)
  if (meta.cancel_at_period_end) {
    if (
      sub.current_period_end &&
      new Date(sub.current_period_end).getTime() < Date.now()
    ) {
      return false
    }
  }
  return true
}

async function registrarLog(
  admin: SupabaseClient,
  opts: {
    officeId: string | null
    officeNome: string | null
    ownerId: string | null
    acao:
      | 'agendada'
      | 'aviso_d7'
      | 'aviso_d1'
      | 'exclusao'
      | 'cancelada_reativacao'
    origem?: 'cron' | 'manual' | 'reativacao'
    resumo?: Record<string, unknown>
  },
) {
  await admin.from('retencao_cancelamento_log').insert({
    office_id: opts.officeId,
    office_nome: opts.officeNome,
    owner_id: opts.ownerId,
    origem: opts.origem || 'cron',
    acao: opts.acao,
    resumo: opts.resumo || {},
  })
}

/** Limpa flags de exclusão programada (reativação dentro do prazo). */
export async function limparRetencaoCancelamento(
  admin: SupabaseClient,
  officeId: string,
  opts?: { ownerId?: string | null; officeNome?: string | null },
): Promise<void> {
  const { data: office } = await admin
    .from('offices')
    .select(
      'id, nome, owner_id, exclusao_programada_em, retencao_cancelamento_inicio',
    )
    .eq('id', officeId)
    .maybeSingle()

  if (!office?.exclusao_programada_em && !office?.retencao_cancelamento_inicio) {
    return
  }

  await admin
    .from('offices')
    .update({
      retencao_cancelamento_inicio: null,
      exclusao_programada_em: null,
      retencao_aviso_d7_em: null,
      retencao_aviso_d1_em: null,
    })
    .eq('id', officeId)

  await registrarLog(admin, {
    officeId,
    officeNome: opts?.officeNome ?? office.nome,
    ownerId: opts?.ownerId ?? office.owner_id,
    acao: 'cancelada_reativacao',
    origem: 'reativacao',
    resumo: { motivo: 'assinatura_reativada' },
  })
}

async function enviarEmailRetencao(opts: {
  email: string
  nome: string
  assunto: string
  html: string
}): Promise<boolean> {
  const key = process.env.RESEND_API_KEY
  if (!key) return false
  try {
    const { Resend } = await import('resend')
    const { logResendError, RESEND_REPLY_TO, resendFromEmail } = await import(
      '@/lib/resend-from'
    )
    const resend = new Resend(key)
    const { error } = await resend.emails.send({
      from: resendFromEmail(),
      to: opts.email,
      replyTo: RESEND_REPLY_TO,
      subject: opts.assunto,
      html: opts.html,
    })
    if (error) {
      logResendError('retencao-cancelamento', error)
      return false
    }
    return true
  } catch {
    return false
  }
}

async function avisarDono(
  admin: SupabaseClient,
  office: OfficeRetencao,
  diasRestantes: number,
  exclusaoEm: string,
) {
  if (!office.owner_id) return
  const { data: owner } = await admin
    .from('lawyers')
    .select('id, email, name')
    .eq('id', office.owner_id)
    .maybeSingle()

  const dataBr = new Date(exclusaoEm).toLocaleDateString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
  })
  const link = `${appBaseUrl()}/configuracoes?tab=privacidade`
  const titulo =
    diasRestantes <= 1
      ? 'Último dia — dados do escritório serão excluídos amanhã'
      : `Dados do escritório serão excluídos em ${diasRestantes} dias`

  await criarNotificacoes(admin, {
    userIds: [office.owner_id],
    titulo,
    tipo: NOTIF_TIPO.warning,
    corpo: `Após o cancelamento/bloqueio, os dados do escritório "${office.nome || office.id}" ficam ${DIAS_RETENCAO_POS_CANCELAMENTO} dias disponíveis para exportação. Exclusão prevista em ${dataBr}. Exporte em Ajustes → Privacidade e dados.`,
    officeId: office.id,
    categoria: 'sistema',
    link,
    refId: office.id,
    meta: {
      tipo: 'retencao_cancelamento_aviso',
      dias_restantes: diasRestantes,
      exclusao_em: exclusaoEm,
    },
  })

  if (owner?.email) {
    await enviarEmailRetencao({
      email: owner.email,
      nome: String(owner.name || ''),
      assunto: `Marple — ${titulo}`,
      html: `
        <p>Olá${owner.name ? `, ${owner.name}` : ''},</p>
        <p>Os dados do escritório <strong>${office.nome || ''}</strong> serão excluídos definitivamente em <strong>${dataBr}</strong> (${diasRestantes} dia(s)).</p>
        <p>Você ainda pode usar <a href="${link}">Exportar tudo</a> em Ajustes → Privacidade e dados.</p>
        <p>Se reativar a assinatura antes dessa data, a exclusão é cancelada e tudo permanece.</p>
      `,
    })
  }
}

/**
 * Exclusão definitiva dos dados do escritório (Storage + banco), com auditoria.
 * Não apaga a conta auth do advogado — só dados de negócio do office.
 */
export async function excluirDadosEscritorioDefinitivo(
  admin: SupabaseClient,
  office: OfficeRetencao,
  opts?: { dry?: boolean },
): Promise<{ ok: boolean; resumo: Record<string, unknown>; falhas: string[] }> {
  const falhas: string[] = []
  const resumo: Record<string, unknown> = {
    clientes: 0,
    documentos: 0,
    modelos: 0,
    anexosStorage: 0,
    exportacoes: 0,
  }

  if (opts?.dry) {
    return { ok: true, resumo: { ...resumo, dry: true }, falhas }
  }

  // Clientes → reutiliza exclusão LGPD
  const { data: clients } = await admin
    .from('clients')
    .select('id')
    .eq('office_id', office.id)
    .limit(5000)

  for (const c of asRows<{ id: string }[]>(clients || [])) {
    const r = await apagarDadosCliente({
      admin,
      clientId: c.id,
      officeId: office.id,
      acionadoPor: null,
      origem: 'retencao_cron',
    })
    resumo.clientes = Number(resumo.clientes) + 1
    if (r.resumo.falhas.length) falhas.push(...r.resumo.falhas)
  }

  // Documentos restantes
  const { data: docs, error: docsErr } = await admin
    .from('documents')
    .select('id')
    .eq('office_id', office.id)
    .limit(5000)
  if (docsErr) falhas.push(docsErr.message)
  else if (docs?.length) {
    const ids = docs.map((d) => d.id)
    const { error } = await admin.from('documents').delete().in('id', ids)
    if (error) falhas.push(`documents: ${error.message}`)
    else resumo.documentos = ids.length
  }

  // Modelos pessoais + storage
  const { data: modelos } = await admin
    .from('modelos_pessoais')
    .select('id, arquivo_template_path')
    .eq('office_id', office.id)
    .limit(2000)

  const pathsModelo: string[] = []
  for (const m of asRows<
    { id: string; arquivo_template_path: string | null }[]
  >(modelos || [])) {
    if (m.arquivo_template_path) pathsModelo.push(m.arquivo_template_path)
  }
  if (pathsModelo.length) {
    for (let i = 0; i < pathsModelo.length; i += 50) {
      const slice = pathsModelo.slice(i, i + 50)
      const { error } = await admin.storage
        .from(BUCKET_MODELOS_PESSOAIS)
        .remove(slice)
      if (error) falhas.push(`modelos-storage: ${error.message}`)
    }
  }
  if (modelos?.length) {
    const { error } = await admin
      .from('modelos_pessoais')
      .delete()
      .eq('office_id', office.id)
    if (error) falhas.push(`modelos: ${error.message}`)
    else resumo.modelos = modelos.length
  }

  // Zips de exportação
  const { data: exports } = await admin
    .from('exportacao_solicitacoes')
    .select('id, storage_path, storage_bucket')
    .eq('office_id', office.id)

  const exportPaths: string[] = []
  for (const e of asRows<
    { id: string; storage_path: string | null; storage_bucket: string | null }[]
  >(exports || [])) {
    if (e.storage_path) exportPaths.push(e.storage_path)
  }
  if (exportPaths.length) {
    const { error } = await admin.storage
      .from(BUCKET_EXPORTACOES)
      .remove(exportPaths)
    if (error) falhas.push(`export-storage: ${error.message}`)
    else resumo.exportacoes = exportPaths.length
  }
  await admin.from('exportacao_solicitacoes').delete().eq('office_id', office.id)

  // Anexos restantes do office
  const { data: arqs } = await admin
    .from('armazenamento_arquivos')
    .select('id, bucket, path')
    .eq('office_id', office.id)

  const porBucket = new Map<string, string[]>()
  for (const a of asRows<{ id: string; bucket: string; path: string }[]>(
    arqs || [],
  )) {
    if (!a.bucket || !a.path) continue
    const list = porBucket.get(a.bucket) || []
    list.push(a.path)
    porBucket.set(a.bucket, list)
  }
  let anexosOk = 0
  for (const [bucket, paths] of porBucket) {
    for (let i = 0; i < paths.length; i += 50) {
      const slice = paths.slice(i, i + 50)
      const { error } = await admin.storage.from(bucket).remove(slice)
      if (error) falhas.push(`${bucket}: ${error.message}`)
      else anexosOk += slice.length
    }
  }
  resumo.anexosStorage = anexosOk
  if (arqs?.length) {
    await admin
      .from('armazenamento_arquivos')
      .delete()
      .eq('office_id', office.id)
  }

  await admin
    .from('offices')
    .update({
      retencao_cancelamento_inicio: null,
      exclusao_programada_em: null,
      retencao_aviso_d7_em: null,
      retencao_aviso_d1_em: null,
    })
    .eq('id', office.id)

  await registrarLog(admin, {
    officeId: office.id,
    officeNome: office.nome,
    ownerId: office.owner_id,
    acao: 'exclusao',
    resumo: { ...resumo, falhas },
  })

  if (office.owner_id) {
    await criarNotificacoes(admin, {
      userIds: [office.owner_id],
      titulo: 'Dados do escritório excluídos definitivamente',
      tipo: NOTIF_TIPO.info,
      corpo: `O prazo de ${DIAS_RETENCAO_POS_CANCELAMENTO} dias após o cancelamento/bloqueio terminou. Os dados do escritório foram removidos.`,
      officeId: office.id,
      categoria: 'sistema',
    })
  }

  return { ok: falhas.length === 0, resumo, falhas }
}

export async function processarRetencaoCancelamento(
  admin: SupabaseClient,
  opts?: { dry?: boolean },
): Promise<ResultadoRetencaoCancelamento> {
  const dry = Boolean(opts?.dry)
  const out: ResultadoRetencaoCancelamento = {
    agendados: 0,
    avisosD7: 0,
    avisosD1: 0,
    excluidos: 0,
    reativados: 0,
    falhas: [],
  }

  const agora = new Date()

  // 1) Offices com flags → reativar se assinatura voltou; senão avisar/excluir
  const { data: officesFlag, error: offErr } = await admin
    .from('offices')
    .select(
      'id, nome, owner_id, retencao_cancelamento_inicio, exclusao_programada_em, retencao_aviso_d7_em, retencao_aviso_d1_em',
    )
    .not('exclusao_programada_em', 'is', null)
    .limit(500)

  if (offErr) {
    if (/does not exist|schema cache|Could not find|exclusao_programada/i.test(offErr.message)) {
      return { ...out, migrationPendente: true }
    }
    out.falhas.push(offErr.message)
    return out
  }

  for (const office of asRows<OfficeRetencao[]>(officesFlag || [])) {
    // Assinatura do dono / office
    let sub: AssinaturaMini | null = null
    if (office.owner_id) {
      const { data: s1 } = await admin
        .from('assinaturas')
        .select(
          'id, office_id, lawyer_id, status, acesso_bloqueado_em, current_period_end, metadata',
        )
        .eq('lawyer_id', office.owner_id)
        .maybeSingle()
      sub = (s1 as AssinaturaMini | null) || null
    }
    if (!sub) {
      const { data: s2 } = await admin
        .from('assinaturas')
        .select(
          'id, office_id, lawyer_id, status, acesso_bloqueado_em, current_period_end, metadata',
        )
        .eq('office_id', office.id)
        .maybeSingle()
      sub = (s2 as AssinaturaMini | null) || null
    }

    if (assinaturaAtivaDeNovo(sub)) {
      if (!dry) {
        await limparRetencaoCancelamento(admin, office.id, {
          ownerId: office.owner_id,
          officeNome: office.nome,
        })
      }
      out.reativados += 1
      continue
    }

    if (!office.exclusao_programada_em) continue
    const diasRestantes = diasEntre(agora, new Date(office.exclusao_programada_em))

    if (diasRestantes <= 0) {
      if (dry) {
        out.excluidos += 1
        continue
      }
      try {
        const r = await excluirDadosEscritorioDefinitivo(admin, office)
        if (r.falhas.length) out.falhas.push(...r.falhas)
        out.excluidos += 1
      } catch (e) {
        out.falhas.push(
          `${office.id}: ${e instanceof Error ? e.message : 'erro'}`,
        )
      }
      continue
    }

    // Aviso D-1
    if (
      diasRestantes <= RETENCAO_CANCELAMENTO_AVISO_D1 &&
      !office.retencao_aviso_d1_em
    ) {
      if (!dry) {
        await avisarDono(
          admin,
          office,
          diasRestantes,
          office.exclusao_programada_em,
        )
        await admin
          .from('offices')
          .update({ retencao_aviso_d1_em: agora.toISOString() })
          .eq('id', office.id)
        await registrarLog(admin, {
          officeId: office.id,
          officeNome: office.nome,
          ownerId: office.owner_id,
          acao: 'aviso_d1',
          resumo: { dias_restantes: diasRestantes },
        })
      }
      out.avisosD1 += 1
      continue
    }

    // Aviso D-7
    if (
      diasRestantes <= RETENCAO_CANCELAMENTO_AVISO_D7 &&
      !office.retencao_aviso_d7_em
    ) {
      if (!dry) {
        await avisarDono(
          admin,
          office,
          diasRestantes,
          office.exclusao_programada_em,
        )
        await admin
          .from('offices')
          .update({ retencao_aviso_d7_em: agora.toISOString() })
          .eq('id', office.id)
        await registrarLog(admin, {
          officeId: office.id,
          officeNome: office.nome,
          ownerId: office.owner_id,
          acao: 'aviso_d7',
          resumo: { dias_restantes: diasRestantes },
        })
      }
      out.avisosD7 += 1
    }
  }

  // 2) Detectar novas assinaturas que devem iniciar retenção
  const { data: subs, error: subErr } = await admin
    .from('assinaturas')
    .select(
      'id, office_id, lawyer_id, status, acesso_bloqueado_em, current_period_end, metadata',
    )
    .in('status', ['cancelada', 'past_due', 'expirada', 'ativa'])
    .limit(800)

  if (subErr) {
    out.falhas.push(subErr.message)
    return out
  }

  for (const sub of asRows<AssinaturaMini[]>(subs || [])) {
    if (!assinaturaDisparaRetencao(sub, agora)) continue

    let officeId = sub.office_id
    if (!officeId && sub.lawyer_id) {
      const { data: lw } = await admin
        .from('lawyers')
        .select('office_id')
        .eq('id', sub.lawyer_id)
        .maybeSingle()
      officeId = lw?.office_id || null
    }
    if (!officeId && sub.lawyer_id) {
      const { data: owned } = await admin
        .from('offices')
        .select('id')
        .eq('owner_id', sub.lawyer_id)
        .maybeSingle()
      officeId = owned?.id || null
    }
    if (!officeId) continue

    const { data: office } = await admin
      .from('offices')
      .select(
        'id, nome, owner_id, retencao_cancelamento_inicio, exclusao_programada_em, retencao_aviso_d7_em, retencao_aviso_d1_em',
      )
      .eq('id', officeId)
      .maybeSingle()

    if (!office) continue
    if (office.exclusao_programada_em) continue

    const inicio = agora.toISOString()
    const exclusao = addDays(agora, DIAS_RETENCAO_POS_CANCELAMENTO).toISOString()

    if (!dry) {
      await admin
        .from('offices')
        .update({
          retencao_cancelamento_inicio: inicio,
          exclusao_programada_em: exclusao,
          retencao_aviso_d7_em: null,
          retencao_aviso_d1_em: null,
        })
        .eq('id', office.id)

      await registrarLog(admin, {
        officeId: office.id,
        officeNome: office.nome,
        ownerId: office.owner_id,
        acao: 'agendada',
        resumo: {
          exclusao_em: exclusao,
          dias: DIAS_RETENCAO_POS_CANCELAMENTO,
          assinatura_status: sub.status,
        },
      })

      await avisarDono(
        admin,
        office as OfficeRetencao,
        DIAS_RETENCAO_POS_CANCELAMENTO,
        exclusao,
      )
    }
    out.agendados += 1
  }

  return out
}
