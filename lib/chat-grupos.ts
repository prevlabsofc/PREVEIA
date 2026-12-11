'use client'

import type { SupabaseClient } from '@supabase/supabase-js'
import { CHAT_SILENCIO_SEMPRE } from '@/lib/chat'
import { chatResult, erroChatAmigavel, logChatRls, type ErroSupabaseLike } from '@/lib/chat-rls'

export type ErroSupabase = ErroSupabaseLike

/** Mensagens amigáveis — sem termos técnicos (RLS, códigos, etc.). */
export function erroChatGrupo(error: ErroSupabase, fallback: string) {
  return erroChatAmigavel(error, fallback)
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
  if (error) {
    logChatRls(error, 'storage', 'upload foto grupo')
    throw new Error(error.message || 'Falha ao enviar a foto do grupo.')
  }
  const { data } = supabase.storage.from('logos').getPublicUrl(path)
  return data.publicUrl
}

/** Upload do papel de parede (bucket privado chat-fundos). Path: <conversation_id>/<uuid>.ext */
export async function uploadFundoGrupo(
  supabase: SupabaseClient,
  conversationId: string,
  file: File
): Promise<string> {
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg'
  const path = `${conversationId}/${crypto.randomUUID()}.${ext}`
  const up = await supabase.storage.from('chat-fundos').upload(path, file, {
    upsert: true,
    contentType: file.type || 'image/jpeg',
  })
  chatResult(up, 'storage', 'upload fundo')
  if (up.error) throw new Error(up.error.message || 'Falha ao enviar o fundo do grupo.')

  const signed = await supabase.storage.from('chat-fundos').createSignedUrl(path, 60 * 60 * 24 * 365)
  chatResult(signed, 'storage', 'signedUrl fundo')
  if (signed.error || !signed.data?.signedUrl) {
    // Fallback: devolve o path; UI pode assinar depois
    return `chat-fundos:${path}`
  }
  // Guarda path canônico; a UI resolve URL assinada
  return path
}

export async function urlAssinadaFundo(
  supabase: SupabaseClient,
  fundoPath: string | null | undefined
): Promise<string | null> {
  if (!fundoPath) return null
  if (/^https?:\/\//i.test(fundoPath)) return fundoPath
  const path = fundoPath.replace(/^chat-fundos:/, '')
  const signed = await supabase.storage.from('chat-fundos').createSignedUrl(path, 60 * 60 * 12)
  chatResult(signed, 'storage', 'signedUrl fundo')
  return signed.data?.signedUrl || null
}

/** Abre conversa pessoal (cria se não existir) — só via RPC SECURITY DEFINER. */
export async function rpcAbrirConversaPessoal(
  supabase: SupabaseClient,
  outroUserId: string
) {
  const res = await supabase.rpc('abrir_conversa_pessoal', {
    p_outro_user: outroUserId,
  })
  chatResult(res, 'rpc', 'abrir_conversa_pessoal')
  return { id: res.data as string | null, error: res.error }
}

/**
 * Cria grupo via RPC SECURITY DEFINER (nunca insert direto em chat_conversations).
 * Foto opcional: aplica depois com chat_update_group / rpcAtualizarGrupo.
 */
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
  // Caminho canônico: criar_grupo (sem insert ... returning no browser)
  const novo = await supabase.rpc('criar_grupo', {
    p_nome: opts.name,
    p_descricao: opts.description || null,
    p_membros: opts.memberIds,
  })
  chatResult(novo, 'rpc', 'criar_grupo')

  if (!novo.error && novo.data) {
    const id = novo.data as string
    if (opts.photoUrl) {
      const foto = await supabase.rpc('chat_update_group', {
        p_conversation_id: id,
        p_name: null,
        p_photo_url: opts.photoUrl,
        p_description: null,
        p_clear_photo: false,
      })
      chatResult(foto, 'rpc', 'chat_update_group foto')
    }
    return { id, error: null as ErroSupabase | null }
  }

  // Fallback se migration ainda não aplicada: assinatura antiga chat_create_group
  if (
    novo.error &&
    (novo.error.code === 'PGRST202' ||
      String(novo.error.message || '').includes('criar_grupo') ||
      String(novo.error.message || '').includes('Could not find the function'))
  ) {
    const res = await supabase.rpc('chat_create_group', {
      p_office_id: opts.officeId,
      p_name: opts.name,
      p_member_ids: opts.memberIds,
      p_photo_url: opts.photoUrl || null,
      p_description: opts.description || null,
    })
    chatResult(res, 'rpc', 'chat_create_group')
    return { id: res.data as string | null, error: res.error }
  }

  return { id: null as string | null, error: novo.error }
}

export async function rpcAdicionarMembros(
  supabase: SupabaseClient,
  conversationId: string,
  memberIds: string[]
) {
  return chatResult(
    await supabase.rpc('chat_add_group_members', {
      p_conversation_id: conversationId,
      p_member_ids: memberIds,
    }),
    'rpc',
    'chat_add_group_members'
  )
}

export async function rpcRemoverMembro(
  supabase: SupabaseClient,
  conversationId: string,
  userId: string
) {
  return chatResult(
    await supabase.rpc('chat_remove_group_member', {
      p_conversation_id: conversationId,
      p_user_id: userId,
    }),
    'rpc',
    'chat_remove_group_member'
  )
}

export async function rpcSetAdmin(
  supabase: SupabaseClient,
  conversationId: string,
  userId: string,
  isAdmin: boolean
) {
  return chatResult(
    await supabase.rpc('chat_set_group_admin', {
      p_conversation_id: conversationId,
      p_user_id: userId,
      p_is_admin: isAdmin,
    }),
    'rpc',
    'chat_set_group_admin'
  )
}

export async function rpcAtualizarGrupo(
  supabase: SupabaseClient,
  opts: {
    conversationId: string
    name?: string | null
    photoUrl?: string | null
    description?: string | null
    clearPhoto?: boolean
    fundoUrl?: string | null
    clearFundo?: boolean
  }
) {
  // Tenta RPC estendida (com fundo); se a migration ainda não existir, cai no shape antigo
  const full = await supabase.rpc('chat_update_group', {
    p_conversation_id: opts.conversationId,
    p_name: opts.name ?? null,
    p_photo_url: opts.photoUrl ?? null,
    p_description: opts.description ?? null,
    p_clear_photo: opts.clearPhoto ?? false,
    p_fundo_url: opts.fundoUrl ?? null,
    p_clear_fundo: opts.clearFundo ?? false,
  })
  if (
    !full.error ||
    (!String(full.error.message || '').includes('fundo') &&
      full.error.code !== 'PGRST202' &&
      !String(full.error.message || '').includes('Could not find'))
  ) {
    return chatResult(full, 'rpc', 'chat_update_group')
  }

  return chatResult(
    await supabase.rpc('chat_update_group', {
      p_conversation_id: opts.conversationId,
      p_name: opts.name ?? null,
      p_photo_url: opts.photoUrl ?? null,
      p_description: opts.description ?? null,
      p_clear_photo: opts.clearPhoto ?? false,
    }),
    'rpc',
    'chat_update_group'
  )
}

export async function rpcFecharGrupo(
  supabase: SupabaseClient,
  conversationId: string,
  fechado: boolean
) {
  return chatResult(
    await supabase.rpc('chat_set_grupo_fechado', {
      p_conversation_id: conversationId,
      p_fechado: fechado,
    }),
    'rpc',
    'chat_set_grupo_fechado'
  )
}

export async function rpcExcluirGrupo(supabase: SupabaseClient, conversationId: string) {
  return chatResult(
    await supabase.rpc('chat_delete_group', { p_conversation_id: conversationId }),
    'rpc',
    'chat_delete_group'
  )
}

/** Upsert de preferências locais (só para mim) — caminho canônico de silenciar/apagar. */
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

  return chatResult(
    await supabase.from('chat_user_prefs').upsert(row, {
      onConflict: 'conversation_id,user_id',
    }),
    'chat_user_prefs',
    'upsert'
  )
}

/** Apagar conversa da própria lista — SOMENTE chat_user_prefs.oculta_em. */
export async function rpcApagarConversa(
  supabase: SupabaseClient,
  conversationId: string,
  userId: string
) {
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
  userId: string
) {
  return rpcSetSilenciada(
    supabase,
    conversationId,
    muted ? CHAT_SILENCIO_SEMPRE : null,
    userId
  )
}

/** Silenciar — SOMENTE chat_user_prefs.silenciada_ate. */
export async function rpcSetSilenciada(
  supabase: SupabaseClient,
  conversationId: string,
  silenciadaAte: string | null,
  userId: string
) {
  return upsertChatPrefs(supabase, {
    conversationId,
    userId,
    silenciadaAte,
  })
}

/** Soft-delete da própria mensagem (ou admin do grupo) via UPDATE apagada_em — nunca mexe em msgs alheias sem ser admin. */
export async function apagarMensagemParaTodos(
  supabase: SupabaseClient,
  messageId: string
) {
  return chatResult(
    await supabase
      .from('chat_messages')
      .update({
        apagada_em: new Date().toISOString(),
        content: 'Mensagem apagada',
      })
      .eq('id', messageId),
    'chat_messages',
    'update soft-delete'
  )
}

export async function editarMensagemPropria(
  supabase: SupabaseClient,
  messageId: string,
  content: string
) {
  return chatResult(
    await supabase
      .from('chat_messages')
      .update({
        content,
        editado_em: new Date().toISOString(),
      })
      .eq('id', messageId),
    'chat_messages',
    'update editar'
  )
}
