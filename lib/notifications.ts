/**
 * Central de Notificações — tipos, helpers e criação unificada.
 * Compatível com a tabela legada (lawyer_id/title/type/read) e com as
 * colunas novas (user_id/corpo/ator_id/ref_id/lida_em/categoria).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { formatDistanceToNowStrict, isToday, isYesterday, differenceInCalendarDays } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { tryCreateAdminClient } from '@/lib/supabase/admin'

export type NotifCategoria = 'mensagens' | 'tarefas' | 'sistema'
export type NotifAba = 'todas' | NotifCategoria

/**
 * Tipos permitidos em `notifications.type` (constraint notifications_type_check).
 * Fonte única — usar só estes valores nos inserts.
 */
export const NOTIFICATION_TYPES = [
  'chat_message',
  'chat',
  'task_assigned',
  'task_done',
  'task_due',
  'task_overdue',
  'task',
  'prazo_tarefa',
  'invite_accepted',
  'office_joined',
  'office_invite',
  'role_changed',
  'petition_generated',
  'client_created',
  'lembrete_contato',
  'success',
  'warning',
  'info',
  'error',
  'cota',
  'aprovacao_cliente',
  'intimacao_nova',
  'intimacao_lembrete',
  'portal_documento',
  'whatsapp_inbound',
  'whatsapp_limite',
  'ia_pedido_acesso',
] as const

export type NotifTipoCanonico = (typeof NOTIFICATION_TYPES)[number]
export type NotifTipo = NotifTipoCanonico | string

export const NOTIF_TIPO = {
  chatMessage: 'chat_message',
  chat: 'chat',
  taskAssigned: 'task_assigned',
  taskDone: 'task_done',
  taskDue: 'task_due',
  taskOverdue: 'task_overdue',
  task: 'task',
  prazoTarefa: 'prazo_tarefa',
  inviteAccepted: 'invite_accepted',
  officeJoined: 'office_joined',
  officeInvite: 'office_invite',
  roleChanged: 'role_changed',
  petitionGenerated: 'petition_generated',
  clientCreated: 'client_created',
  lembreteContato: 'lembrete_contato',
  success: 'success',
  warning: 'warning',
  info: 'info',
  error: 'error',
  cota: 'cota',
  aprovacaoCliente: 'aprovacao_cliente',
  intimacaoNova: 'intimacao_nova',
  intimacaoLembrete: 'intimacao_lembrete',
  portalDocumento: 'portal_documento',
  whatsappInbound: 'whatsapp_inbound',
  whatsappLimite: 'whatsapp_limite',
  iaPedidoAcesso: 'ia_pedido_acesso',
} as const satisfies Record<string, NotifTipoCanonico>

export function normalizarNotifTipo(tipo?: string | null): NotifTipoCanonico {
  const t = String(tipo || 'info').trim()
  if ((NOTIFICATION_TYPES as readonly string[]).includes(t)) {
    return t as NotifTipoCanonico
  }
  return 'info'
}

export interface NotificationRow {
  id: string
  lawyer_id?: string
  user_id?: string | null
  title: string
  type?: string | null
  corpo?: string | null
  link?: string | null
  office_id?: string | null
  ator_id?: string | null
  ref_id?: string | null
  categoria?: NotifCategoria | string | null
  document_id?: string | null
  status?: string | null
  progress?: number | null
  read?: boolean | null
  lida_em?: string | null
  unread_count?: number | null
  meta?: Record<string, unknown> | null
  ocultada_em?: string | null
  created_at: string
  /** join opcional do ator */
  ator?: {
    id?: string
    name?: string | null
    display_name?: string | null
    logo_url?: string | null
  } | null
}

export interface NotificationPreferences {
  mensagens: boolean
  tarefas: boolean
  sistema: boolean
}

export const DEFAULT_NOTIF_PREFS: NotificationPreferences = {
  mensagens: true,
  tarefas: true,
  sistema: true,
}

export const STATUS_EM_ANDAMENTO = [
  'pending',
  'running',
  'processing',
  'in_progress',
  'em_andamento',
]

export function estaEmAndamento(n: Pick<NotificationRow, 'status'>) {
  return typeof n.status === 'string' && STATUS_EM_ANDAMENTO.includes(n.status)
}

export function categoriaDeTipo(tipo?: string | null): NotifCategoria {
  if (!tipo) return 'sistema'
  if (tipo === 'chat_message' || tipo === 'chat') return 'mensagens'
  if (
    tipo === 'prazo_tarefa' ||
    tipo.startsWith('task_') ||
    tipo === 'task' ||
    tipo === 'intimacao_nova' ||
    tipo === 'intimacao_lembrete'
  ) {
    return 'tarefas'
  }
  return 'sistema'
}

export function destinatarioId(n: NotificationRow): string | null {
  return n.user_id || n.lawyer_id || null
}

export function estaNaoLida(n: NotificationRow): boolean {
  return n.read !== true
}

/** Tempo relativo em PT: agora, há 5 min, ontem, há 3 dias… */
export function tempoRelativo(iso: string, agora = new Date()): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const diffSec = Math.floor((agora.getTime() - d.getTime()) / 1000)
  if (diffSec < 45) return 'agora'
  if (isYesterday(d)) return 'ontem'
  if (isToday(d) || differenceInCalendarDays(agora, d) < 7) {
    return formatDistanceToNowStrict(d, { addSuffix: true, locale: ptBR })
      .replace('aproximadamente ', '')
      .replace('cerca de ', '')
  }
  return formatDistanceToNowStrict(d, { addSuffix: true, locale: ptBR })
}

export type CriarNotificacaoOpts = {
  userIds: string[]
  titulo: string
  tipo?: NotifTipo
  corpo?: string | null
  link?: string | null
  officeId?: string | null
  atorId?: string | null
  refId?: string | null
  categoria?: NotifCategoria
  documentId?: string | null
  status?: string | null
  progress?: number | null
  meta?: Record<string, unknown>
  excluirId?: string | null
  /** Se true, tenta RPC security definer; fallback insert direto */
  preferRpc?: boolean
}

/**
 * Fan-out de notificações. Preferência do destinatário é aplicada no RPC;
 * no insert direto o filtro de prefs fica a cargo do caller (ou do trigger).
 */
export async function criarNotificacoes(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: any,
  opts: CriarNotificacaoOpts
): Promise<number> {
  const ids = [...new Set(opts.userIds.filter((id) => id && id !== opts.excluirId))]
  if (!ids.length || !opts.titulo?.trim()) return 0

  const tipo = normalizarNotifTipo(opts.tipo)
  const categoria = opts.categoria || categoriaDeTipo(tipo)
  let criadas = 0

  // criar_notificacao é SECURITY DEFINER só para service_role (SEC Advisor).
  const rpcClient = tryCreateAdminClient() || db

  for (const userId of ids) {
    try {
      if (opts.preferRpc !== false) {
        const { data, error } = await rpcClient.rpc('criar_notificacao', {
          p_user_id: userId,
          p_titulo: opts.titulo,
          p_tipo: tipo,
          p_corpo: opts.corpo ?? null,
          p_link: opts.link ?? null,
          p_office_id: opts.officeId ?? null,
          p_ator_id: opts.atorId ?? null,
          p_ref_id: opts.refId ?? null,
          p_categoria: categoria,
          p_document_id: opts.documentId ?? null,
          p_status: opts.status ?? 'done',
          p_progress: opts.progress ?? 100,
          p_meta: opts.meta ?? {},
        })
        if (!error && data) {
          criadas += 1
          continue
        }
        if (error) {
          console.error('[notifications] rpc criar_notificacao:', error.message)
        }
      }

      const payload = {
        lawyer_id: userId,
        user_id: userId,
        title: opts.titulo,
        type: tipo,
        corpo: opts.corpo ?? null,
        link: opts.link ?? null,
        office_id: opts.officeId ?? null,
        ator_id: opts.atorId ?? null,
        ref_id: opts.refId ?? null,
        categoria,
        document_id: opts.documentId ?? null,
        status: opts.status ?? 'done',
        progress: opts.progress ?? 100,
        read: false,
        unread_count: 1,
        meta: opts.meta ?? {},
      }

      const { error } = await db.from('notifications').insert(payload)
      if (error) {
        console.error('[notifications] insert:', error.message, error.code)
        // Fallback sem colunas novas (migration ainda não aplicada)
        const { error: err2 } = await db.from('notifications').insert({
          lawyer_id: userId,
          title: opts.titulo,
          type: tipo,
          link: opts.link ?? null,
          document_id: opts.documentId ?? null,
          status: opts.status ?? 'done',
          progress: opts.progress ?? 100,
          read: false,
        })
        if (!err2) criadas += 1
        else console.error('[notifications] insert fallback:', err2.message)
      } else {
        criadas += 1
      }
    } catch (e) {
      // Notificação nunca deve derrubar o fluxo principal (chat, petição, etc.)
      console.error(
        '[notifications] falha ignorada:',
        e instanceof Error ? e.message : e,
      )
    }
  }

  return criadas
}

export async function carregarPreferencias(
  db: SupabaseClient,
  userId: string
): Promise<NotificationPreferences> {
  const { data, error } = await db
    .from('notification_preferences')
    .select('mensagens, tarefas, sistema')
    .eq('user_id', userId)
    .maybeSingle()
  if (error || !data) return { ...DEFAULT_NOTIF_PREFS }
  return {
    mensagens: data.mensagens !== false,
    tarefas: data.tarefas !== false,
    sistema: data.sistema !== false,
  }
}

export async function salvarPreferencias(
  db: SupabaseClient,
  userId: string,
  prefs: NotificationPreferences
): Promise<{ ok: boolean; error?: string }> {
  const { error } = await db.from('notification_preferences').upsert(
    {
      user_id: userId,
      mensagens: prefs.mensagens,
      tarefas: prefs.tarefas,
      sistema: prefs.sistema,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  )
  if (error) return { ok: false, error: error.message }
  return { ok: true }
}

export const NOTIF_PAGE_SIZE = 30
export const NOTIF_MAX_AGE_DAYS = 30

export function corte30DiasIso(agora = new Date()): string {
  const d = new Date(agora)
  d.setDate(d.getDate() - NOTIF_MAX_AGE_DAYS)
  return d.toISOString()
}
