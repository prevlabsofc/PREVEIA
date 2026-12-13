/**
 * Avisos para admin_conteudo + cópia super admin.
 * Canais: notificação app + e-mail Resend + WhatsApp (se opt-in).
 */

import { Resend } from 'resend'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { criarNotificacoes, NOTIF_TIPO } from '@/lib/notifications'
import { logResendError, RESEND_REPLY_TO, resendFromEmail } from '@/lib/resend-from'
import { listarDestinatariosAvisos } from './auth'
import { LINK_ADMIN_MONITOR } from './constantes'
import type { MonitorItem, NivelMonitor } from './tipos'

type Client = SupabaseClient<Database>

async function emailsDosIds(
  client: Client,
  ids: string[],
): Promise<Array<{ id: string; email: string; name: string | null; whatsapp: string | null }>> {
  if (!ids.length) return []
  const { data } = await client
    .from('lawyers')
    .select('id, email, name, whatsapp')
    .in('id', ids)
  return (data || [])
    .filter((r) => r.email)
    .map((r) => ({
      id: r.id,
      email: String(r.email),
      name: r.name,
      whatsapp: r.whatsapp,
    }))
}

async function enviarEmail(opts: {
  to: string[]
  subject: string
  html: string
}): Promise<boolean> {
  const key = process.env.RESEND_API_KEY
  if (!key || !opts.to.length) return false
  try {
    const resend = new Resend(key)
    const { error } = await resend.emails.send({
      from: resendFromEmail(),
      to: opts.to,
      replyTo: RESEND_REPLY_TO,
      subject: opts.subject,
      html: opts.html,
    })
    if (error) {
      logResendError('monitor-fontes', error)
      return false
    }
    return true
  } catch (e) {
    console.error('[monitor-fontes] email', e)
    return false
  }
}

function linkItem(itemId?: string | null): string {
  const base = process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || ''
  const path = itemId
    ? `${LINK_ADMIN_MONITOR}?item=${itemId}`
    : LINK_ADMIN_MONITOR
  return base ? `${base.replace(/\/$/, '')}${path}` : path
}

export async function avisarNovoItem(
  client: Client,
  item: MonitorItem,
  opts?: { imediato?: boolean },
): Promise<void> {
  const imediato = opts?.imediato ?? item.nivel === 'urgente'
  if (!imediato && item.nivel !== 'urgente') {
    // importante/informativo → resumo diário às 7h
    return
  }

  const dest = await listarDestinatariosAvisos(client)
  const userIds = [...new Set([...dest.adminConteudoIds, ...dest.superAdminIds])]
  if (!userIds.length) return

  const titulo =
    item.nivel === 'urgente'
      ? `[Urgente] Monitor: ${item.titulo}`
      : `Monitor: ${item.titulo}`
  const corpo = [
    item.resumo || item.o_que_mudou || '',
    `Fonte: ${item.fonte_url}`,
    item.trecho ? `Trecho: ${item.trecho.slice(0, 280)}` : '',
  ]
    .filter(Boolean)
    .join('\n')

  await criarNotificacoes(client, {
    userIds,
    titulo,
    corpo,
    tipo: NOTIF_TIPO.warning,
    categoria: 'sistema',
    link: `${LINK_ADMIN_MONITOR}?item=${item.id}`,
    refId: item.id,
    meta: {
      monitor: true,
      nivel: item.nivel,
      categoria: item.categoria,
      copia_super_admin: true,
    },
  })

  const people = await emailsDosIds(client, userIds)
  await enviarEmail({
    to: people.map((p) => p.email),
    subject: titulo,
    html: `<p>${corpo.replace(/\n/g, '<br/>')}</p><p><a href="${linkItem(item.id)}">Abrir no painel</a></p>`,
  })

  // WhatsApp: apenas se houver template/config — soft-fail
  try {
    const { whatsappHabilitado } = await import('@/lib/whatsapp/config')
    if (!whatsappHabilitado()) return
    // TODO-INTEGRACAO: template oficial Meta para alertas internos admin
    // Sem template aprovado, não envia para não violar política.
  } catch {
    /* ignore */
  }
}

export async function avisarValorAplicadoIa(
  client: Client,
  opts: {
    chave: string
    valor: number
    vigencia: string
    valorId: string
  },
): Promise<void> {
  const dest = await listarDestinatariosAvisos(client)
  const userIds = [...new Set([...dest.adminConteudoIds, ...dest.superAdminIds])]
  if (!userIds.length) return

  const fmt = opts.valor.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  })
  const vig = opts.vigencia.split('-').reverse().join('/')
  const titulo = `IA atualizou ${opts.chave}`
  const corpo = `IA atualizou ${rotuloChave(opts.chave)} para ${fmt} a partir de ${vig}. Desfazer no painel.`

  await criarNotificacoes(client, {
    userIds,
    titulo,
    corpo,
    tipo: NOTIF_TIPO.info,
    categoria: 'sistema',
    link: `${LINK_ADMIN_MONITOR}?aba=aplicados&valor=${opts.valorId}`,
    meta: { monitor: true, valor_id: opts.valorId, desfazer: true },
  })

  const people = await emailsDosIds(client, userIds)
  await enviarEmail({
    to: people.map((p) => p.email),
    subject: titulo,
    html: `<p>${corpo}</p><p><a href="${linkItem()}">Abrir monitor / Desfazer</a></p>`,
  })
}

function rotuloChave(chave: string): string {
  const map: Record<string, string> = {
    salario_minimo: 'o salário mínimo',
    teto_rgps: 'o teto do RGPS',
    limite_rpv: 'o limite do RPV',
    inpc_mes: 'o INPC',
    ipca_mes: 'o IPCA',
  }
  return map[chave] || chave
}

export async function enviarResumoDiario(
  client: Client,
): Promise<{ enviados: number }> {
  const { data } = await client
    .from('monitor_itens')
    .select('*')
    .eq('status', 'pendente')
    .in('nivel', ['importante', 'informativo'] satisfies NivelMonitor[])
    .gte(
      'created_at',
      new Date(Date.now() - 36 * 3600 * 1000).toISOString(),
    )
    .order('created_at', { ascending: false })
    .limit(100)

  const itens = data || []
  if (!itens.length) return { enviados: 0 }

  const dest = await listarDestinatariosAvisos(client)
  const userIds = [...new Set([...dest.adminConteudoIds, ...dest.superAdminIds])]
  if (!userIds.length) return { enviados: 0 }

  const linhas = itens
    .map((r) => {
      const nivel = String(r.nivel)
      const titulo = String(r.titulo)
      return `• [${nivel}] ${titulo}`
    })
    .join('\n')

  const titulo = `Monitor de fontes — resumo diário (${itens.length})`
  await criarNotificacoes(client, {
    userIds,
    titulo,
    corpo: linhas.slice(0, 3500),
    tipo: NOTIF_TIPO.info,
    categoria: 'sistema',
    link: LINK_ADMIN_MONITOR,
    meta: { monitor: true, resumo_diario: true },
  })

  const people = await emailsDosIds(client, userIds)
  const ok = await enviarEmail({
    to: people.map((p) => p.email),
    subject: titulo,
    html: `<pre style="font-family:sans-serif">${linhas.replace(/</g, '&lt;')}</pre><p><a href="${linkItem()}">Abrir painel</a></p>`,
  })

  return { enviados: ok ? people.length : 0 }
}

export async function processarLembretesPendencia(
  client: Client,
): Promise<{ lembrete3: number; lembrete7: number }> {
  const agora = Date.now()
  const { data } = await client
    .from('monitor_itens')
    .select('*')
    .eq('status', 'pendente')
    .limit(200)

  let lembrete3 = 0
  let lembrete7 = 0
  const dest = await listarDestinatariosAvisos(client)

  for (const raw of data || []) {
    const created = new Date(String(raw.created_at)).getTime()
    const dias = (agora - created) / (24 * 3600 * 1000)
    const id = String(raw.id)
    const titulo = String(raw.titulo)

    if (dias >= 3 && !raw.lembrete_3d_em) {
      await criarNotificacoes(client, {
        userIds: dest.adminConteudoIds.length
          ? dest.adminConteudoIds
          : dest.superAdminIds,
        titulo: `Lembrete: pendência há 3 dias — ${titulo}`,
        corpo: 'Há um item do monitor aguardando aprovação.',
        tipo: NOTIF_TIPO.warning,
        categoria: 'sistema',
        link: `${LINK_ADMIN_MONITOR}?item=${id}`,
      })
      await client
        .from('monitor_itens')
        .update({ lembrete_3d_em: new Date().toISOString() })
        .eq('id', id)
      lembrete3++
    }

    if (dias >= 7 && !raw.lembrete_7d_em) {
      // 7 dias → também super admin
      const ids = [...new Set([...dest.adminConteudoIds, ...dest.superAdminIds])]
      await criarNotificacoes(client, {
        userIds: ids,
        titulo: `Escalado: pendência há 7 dias — ${titulo}`,
        corpo: 'Item do monitor sem aprovação há 7 dias (cópia ao super admin).',
        tipo: NOTIF_TIPO.error,
        categoria: 'sistema',
        link: `${LINK_ADMIN_MONITOR}?item=${id}`,
      })
      await client
        .from('monitor_itens')
        .update({ lembrete_7d_em: new Date().toISOString() })
        .eq('id', id)
      lembrete7++
    }
  }

  return { lembrete3, lembrete7 }
}

export async function avisarFonteComErroPersistente(
  client: Client,
): Promise<number> {
  const { data } = await client
    .from('fontes_monitoradas')
    .select('id, nome, erros_seguidos, ultimo_erro')
    .gte('erros_seguidos', 3)
    .eq('ativo', true)
    .limit(50)

  if (!data?.length) return 0
  const dest = await listarDestinatariosAvisos(client)
  if (!dest.superAdminIds.length) return 0

  for (const f of data) {
    await criarNotificacoes(client, {
      userIds: dest.superAdminIds,
      titulo: `Fonte com erro 3+ dias: ${f.nome}`,
      corpo: String(f.ultimo_erro || 'Erro recorrente no monitor'),
      tipo: NOTIF_TIPO.error,
      categoria: 'sistema',
      link: `${LINK_ADMIN_MONITOR}?aba=fontes`,
      meta: { fonte_id: f.id },
    })
  }
  return data.length
}
