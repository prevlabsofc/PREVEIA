/**
 * Gerenciador único de canais Realtime por nome (ref-count).
 * Evita recriar o mesmo canal em loop quando vários hooks montam/desmontam.
 * Meta: ≤3 canais ativos por aba.
 */

import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js'
import { getBrowserSupabase } from '@/lib/supabase/client'

type ChannelEntry = {
  channel: RealtimeChannel
  refs: number
  paused: boolean
  /** Reconstrói o canal após pause (visibility). */
  setup: (channel: RealtimeChannel) => RealtimeChannel
}

const entries = new Map<string, ChannelEntry>()

function logChannels(supabase: SupabaseClient) {
  if (process.env.NODE_ENV !== 'development') return
  const n = supabase.getChannels().length
  // eslint-disable-next-line no-console
  console.debug(`[realtime] canais ativos: ${n}`)
}

/**
 * Obtém ou cria um canal pelo nome. Cada acquire precisa de um release.
 * `setup` registra listeners (.on) antes do subscribe — só roda na criação
 * ou ao retomar após pause.
 */
export function acquireChannel(
  name: string,
  setup: (channel: RealtimeChannel) => RealtimeChannel,
  supabase: SupabaseClient = getBrowserSupabase(),
): { channel: RealtimeChannel; release: () => void } {
  let entry = entries.get(name)
  if (entry) {
    entry.refs += 1
    return {
      channel: entry.channel,
      release: () => releaseChannel(name, supabase),
    }
  }

  const channel = setup(supabase.channel(name)).subscribe()
  entry = { channel, refs: 1, paused: false, setup }
  entries.set(name, entry)
  logChannels(supabase)

  return {
    channel,
    release: () => releaseChannel(name, supabase),
  }
}

function releaseChannel(name: string, supabase: SupabaseClient) {
  const entry = entries.get(name)
  if (!entry) return
  entry.refs -= 1
  if (entry.refs > 0) return
  entries.delete(name)
  void supabase.removeChannel(entry.channel)
  logChannels(supabase)
}

/** Pausa todos os canais gerenciados (aba oculta). */
export function pauseAllManagedChannels(
  supabase: SupabaseClient = getBrowserSupabase(),
) {
  for (const [name, entry] of entries) {
    if (entry.paused) continue
    entry.paused = true
    void supabase.removeChannel(entry.channel)
    // Mantém entry no map com refs; channel será recriado no resume.
    entries.set(name, entry)
  }
  logChannels(supabase)
}

/** Retoma canais pausados. */
export function resumeAllManagedChannels(
  supabase: SupabaseClient = getBrowserSupabase(),
) {
  for (const [name, entry] of entries) {
    if (!entry.paused) continue
    const channel = entry.setup(supabase.channel(name)).subscribe()
    entry.channel = channel
    entry.paused = false
    entries.set(name, entry)
  }
  logChannels(supabase)
}

export function getManagedChannelCount() {
  return entries.size
}

/** Envia broadcast em um canal já adquirido (por nome). */
export async function sendBroadcast(
  channelName: string,
  event: string,
  payload: Record<string, unknown>,
  supabase: SupabaseClient = getBrowserSupabase(),
) {
  const entry = entries.get(channelName)
  const channel =
    entry && !entry.paused
      ? entry.channel
      : supabase.channel(channelName)

  const result = await channel.send({
    type: 'broadcast',
    event,
    payload,
  })

  // Se usamos canal temporário só para send, remove.
  if (!entry || entry.paused) {
    void supabase.removeChannel(channel)
  }
  return result
}
