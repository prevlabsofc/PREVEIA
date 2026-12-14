/**
 * Gerenciador único de canais Realtime por nome (ref-count).
 * Evita recriar o mesmo canal em loop quando vários hooks montam/desmontam.
 * Meta: ≤3 canais ativos por aba.
 */

import type {
  RealtimeChannel,
  RealtimeChannelOptions,
  SupabaseClient,
} from '@supabase/supabase-js'
import { getBrowserSupabase } from '@/lib/supabase/client'

type SetupFn = (channel: RealtimeChannel) => RealtimeChannel
type StatusFn = (status: string, channel: RealtimeChannel) => void

export type AcquireChannelOpts = {
  supabase?: SupabaseClient
  /** Opções do canal (ex.: presence key). */
  options?: RealtimeChannelOptions
  /** Callback de status SUBSCRIBED/… (útil para presence.track). */
  onStatus?: StatusFn
}

type ChannelEntry = {
  channel: RealtimeChannel
  refs: number
  paused: boolean
  setups: SetupFn[]
  onStatus: StatusFn[]
  options?: RealtimeChannelOptions
}

const entries = new Map<string, ChannelEntry>()

function logChannels(supabase: SupabaseClient) {
  if (process.env.NODE_ENV !== 'development') return
  const n = supabase.getChannels().length
  // eslint-disable-next-line no-console
  console.debug(`[realtime] canais ativos: ${n}`)
}

function buildChannel(
  supabase: SupabaseClient,
  name: string,
  entry: ChannelEntry,
): RealtimeChannel {
  let channel = entry.options
    ? supabase.channel(name, entry.options)
    : supabase.channel(name)
  for (const setup of entry.setups) {
    channel = setup(channel)
  }
  return channel.subscribe((status) => {
    const current = entries.get(name)
    if (!current) return
    current.channel = channel
    for (const fn of current.onStatus) {
      try {
        fn(status, channel)
      } catch {
        // ignore
      }
    }
  })
}

/**
 * Obtém ou cria um canal pelo nome. Cada acquire precisa de um release.
 * Setups adicionais (2º+ consumidor no mesmo nome) são aplicados no canal
 * existente e guardados para resume após pause (visibility).
 */
export function acquireChannel(
  name: string,
  setup: SetupFn,
  opts: AcquireChannelOpts = {},
): { channel: RealtimeChannel; release: () => void } {
  const supabase = opts.supabase ?? getBrowserSupabase()
  const onStatus = opts.onStatus

  let entry = entries.get(name)
  if (entry) {
    entry.refs += 1
    entry.setups.push(setup)
    if (onStatus) entry.onStatus.push(onStatus)
    if (!entry.paused) {
      setup(entry.channel)
      if (onStatus && entry.channel.state === 'joined') {
        onStatus('SUBSCRIBED', entry.channel)
      }
    }
    return {
      channel: entry.channel,
      release: () => releaseChannel(name, supabase, setup, onStatus),
    }
  }

  entry = {
    channel: null as unknown as RealtimeChannel,
    refs: 1,
    paused: false,
    setups: [setup],
    onStatus: onStatus ? [onStatus] : [],
    options: opts.options,
  }
  entries.set(name, entry)
  entry.channel = buildChannel(supabase, name, entry)
  logChannels(supabase)

  return {
    channel: entry.channel,
    release: () => releaseChannel(name, supabase, setup, onStatus),
  }
}

function releaseChannel(
  name: string,
  supabase: SupabaseClient,
  setup: SetupFn,
  onStatus?: StatusFn,
) {
  const entry = entries.get(name)
  if (!entry) return
  const idx = entry.setups.indexOf(setup)
  if (idx >= 0) entry.setups.splice(idx, 1)
  if (onStatus) {
    const si = entry.onStatus.indexOf(onStatus)
    if (si >= 0) entry.onStatus.splice(si, 1)
  }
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
    entry.channel = buildChannel(supabase, name, entry)
    entry.paused = false
    entries.set(name, entry)
  }
  logChannels(supabase)
}

export function getManagedChannelCount() {
  return entries.size
}

export function getManagedChannel(name: string): RealtimeChannel | null {
  const entry = entries.get(name)
  if (!entry || entry.paused) return null
  return entry.channel
}

function isChannelJoined(channel: RealtimeChannel) {
  return channel.state === 'joined'
}

async function broadcastViaHttp(
  channel: RealtimeChannel,
  event: string,
  payload: Record<string, unknown>,
) {
  return channel.httpSend(event, payload)
}

async function broadcastViaSocket(
  channel: RealtimeChannel,
  event: string,
  payload: Record<string, unknown>,
) {
  return channel.send({
    type: 'broadcast',
    event,
    payload,
  })
}

/**
 * Envia broadcast em um canal já adquirido (por nome).
 * - Canal SUBSCRIBED (joined): usa send() via WebSocket.
 * - Caso contrário: httpSend() explícito (evita fallback REST implícito).
 * Falhas de conexão fazem 1 retry; erros não propagam para não quebrar o chat.
 */
export async function sendBroadcast(
  channelName: string,
  event: string,
  payload: Record<string, unknown>,
  supabase: SupabaseClient = getBrowserSupabase(),
) {
  const attempt = async () => {
    const entry = entries.get(channelName)
    const managed = entry && !entry.paused ? entry.channel : null

    if (managed && isChannelJoined(managed)) {
      const result = await broadcastViaSocket(managed, event, payload)
      if (result === 'ok') return result
      // Socket falhou (timeout/error): REST explícito, sem warning de fallback
      return broadcastViaHttp(managed, event, payload)
    }

    const channel = managed ?? supabase.channel(channelName)
    const ephemeral = !managed
    try {
      return await broadcastViaHttp(channel, event, payload)
    } finally {
      if (ephemeral) {
        void supabase.removeChannel(channel)
      }
    }
  }

  try {
    return await attempt()
  } catch {
    try {
      return await attempt()
    } catch {
      // best-effort: chat segue com persistência no banco
      return 'error' as const
    }
  }
}
