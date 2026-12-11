'use client'

import type { SupabaseClient } from '@supabase/supabase-js'
import { CHAT_SILENCIO_SEMPRE } from '@/lib/chat'

type ErroSupabase = { code?: string; message?: string } | null

/** Mensagens amigáveis — sem termos técnicos (RLS, códigos, etc.). */
export function erroChatGrupo(error: ErroSupabase, fallback: string) {
  if (!error) return fallback
  if (typeof console !== 'undefined') {
    console.error('[chat]', fallback, error.code || '', error.message || error)
  }
  if (error.code === 'PGRST205' || error.code === '42P01')
    return 'Não foi possível concluir. Tente novamente em instantes.'
  if (error.code === 'PGRST202' || error.message?.includes('Could not find the function'))
    return 'Não foi possível concluir. Tente novamente em instantes.'
  if (error.code === '42501') return 'Você não tem permissão para esta ação.'
  const msg = (error.message || '').toLowerCase()
  if (msg.includes('permission') || msg.includes('rls') || msg.includes('policy') || msg.includes('sem permissão'))
    return 'Você não tem permissão para esta ação.'
  return fallback
}

export async function uploadFotoGrupo(
  supabase: SupabaseClient,
  officeId: string,
  file: File
): Promise<string> {
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg'
  const path = `chat-groups/${officeId}/${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage.from('logos').upload(path, file, {
    upsert: true,
    contentType: file.type || 'image/jpeg',
  })
  if (error) throw new Error(error.message || 'Falha ao enviar a foto do grupo.')
  const { data } = supabase.storage.from('logos').getPublicUrl(path)
  return data.publicUrl
}

export async function rpcCriarGrupo(
  supabase: SupabaseClient,
  opts: {
    officeId: string
    name: string
    memberIds: string[]
    photoUrl?: string | null
    description?: string | null
  }
) {
  const { data, error } = await supabase.rpc('chat_create_group', {
    p_office_id: opts.officeId,
    p_name: opts.name,
    p_member_ids: opts.memberIds,
    p_photo_url: opts.photoUrl || null,
    p_description: opts.description || null,
  })
  return { id: data as string | null, error }
}

export async function rpcAdicionarMembros(
  supabase: SupabaseClient,
  conversationId: string,
  memberIds: string[]
) {
  return supabase.rpc('chat_add_group_members', {
    p_conversation_id: conversationId,
    p_member_ids: memberIds,
  })
}

export async function rpcRemoverMembro(
  supabase: SupabaseClient,
  conversationId: string,
  userId: string
) {
  return supabase.rpc('chat_remove_group_member', {
    p_conversation_id: conversationId,
    p_user_id: userId,
  })
}

export async function rpcSetAdmin(
  supabase: SupabaseClient,
  conversationId: string,
  userId: string,
  isAdmin: boolean
) {
  return supabase.rpc('chat_set_group_admin', {
    p_conversation_id: conversationId,
    p_user_id: userId,
    p_is_admin: isAdmin,
  })
}

export async function rpcAtualizarGrupo(
  supabase: SupabaseClient,
  opts: {
    conversationId: string
    name?: string | null
    photoUrl?: string | null
    description?: string | null
    clearPhoto?: boolean
  }
) {
  return supabase.rpc('chat_update_group', {
    p_conversation_id: opts.conversationId,
    p_name: opts.name ?? null,
    p_photo_url: opts.photoUrl ?? null,
    p_description: opts.description ?? null,
    p_clear_photo: opts.clearPhoto ?? false,
  })
}

export async function rpcExcluirGrupo(supabase: SupabaseClient, conversationId: string) {
  return supabase.rpc('chat_delete_group', { p_conversation_id: conversationId })
}

/** Upsert de preferências locais (só para mim). */
export async function upsertChatPrefs(
  supabase: SupabaseClient,
  opts: {
    conversationId: string
    userId: string
    silenciadaAte?: string | null
    ocultaEm?: string | null
  }
) {
  const agora = new Date().toISOString()
  const row: Record<string, unknown> = {
    conversation_id: opts.conversationId,
    user_id: opts.userId,
    updated_at: agora,
  }

  if ('silenciadaAte' in opts) {
    const ate = opts.silenciadaAte ?? null
    row.silenciada_ate = ate
    row.muted = Boolean(ate && new Date(ate).getTime() > Date.now())
  }
  if ('ocultaEm' in opts) {
    const oculta = opts.ocultaEm ?? null
    row.oculta_em = oculta
    row.hidden_at = oculta
  }

  return supabase.from('chat_user_prefs').upsert(row, {
    onConflict: 'conversation_id,user_id',
  })
}

export async function rpcApagarConversa(
  supabase: SupabaseClient,
  conversationId: string,
  userId?: string
) {
  const { error } = await supabase.rpc('chat_hide_conversation', {
    p_conversation_id: conversationId,
  })
  if (!error) return { error: null }
  if (!userId) return { error }
  // Fallback: upsert direto (RLS só user_id = auth.uid())
  return upsertChatPrefs(supabase, {
    conversationId,
    userId,
    ocultaEm: new Date().toISOString(),
  })
}

export type OpcaoSilencio = '8h' | '1semana' | 'sempre' | 'reativar'

export function silenciadaAteDeOpcao(opcao: OpcaoSilencio): string | null {
  if (opcao === 'reativar') return null
  if (opcao === 'sempre') return CHAT_SILENCIO_SEMPRE
  const d = new Date()
  if (opcao === '8h') d.setHours(d.getHours() + 8)
  else d.setDate(d.getDate() + 7)
  return d.toISOString()
}

export async function rpcSetMuted(
  supabase: SupabaseClient,
  conversationId: string,
  muted: boolean,
  userId?: string
) {
  return rpcSetSilenciada(
    supabase,
    conversationId,
    muted ? CHAT_SILENCIO_SEMPRE : null,
    userId
  )
}

export async function rpcSetSilenciada(
  supabase: SupabaseClient,
  conversationId: string,
  silenciadaAte: string | null,
  userId?: string
) {
  const { error } = await supabase.rpc('chat_set_silenciada', {
    p_conversation_id: conversationId,
    p_silenciada_ate: silenciadaAte,
  })
  if (!error) return { error: null }

  // Compat: função boolean antiga
  const legacy = await supabase.rpc('chat_set_muted', {
    p_conversation_id: conversationId,
    p_muted: Boolean(silenciadaAte),
  })
  if (!legacy.error) return { error: null }

  if (!userId) return { error: error || legacy.error }
  return upsertChatPrefs(supabase, {
    conversationId,
    userId,
    silenciadaAte,
  })
}
