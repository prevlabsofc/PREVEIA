'use client'

import type { SupabaseClient } from '@supabase/supabase-js'

type ErroSupabase = { code?: string; message?: string } | null

export function erroChatGrupo(error: ErroSupabase, fallback: string) {
  if (!error) return fallback
  if (error.code === 'PGRST205' || error.code === '42P01')
    return 'Aplique a migração 20270102_chat_grupos_whatsapp.sql no Supabase.'
  if (error.code === 'PGRST202' || error.message?.includes('Could not find the function'))
    return 'Funções de grupo ainda não estão no banco. Aplique 20270102_chat_grupos_whatsapp.sql.'
  if (error.code === '42501') return 'Sem permissão para esta ação no grupo.'
  return error.message ? `${fallback} (${error.message})` : fallback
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

export async function rpcApagarConversa(supabase: SupabaseClient, conversationId: string) {
  return supabase.rpc('chat_hide_conversation', { p_conversation_id: conversationId })
}

export async function rpcSetMuted(
  supabase: SupabaseClient,
  conversationId: string,
  muted: boolean
) {
  return supabase.rpc('chat_set_muted', {
    p_conversation_id: conversationId,
    p_muted: muted,
  })
}
