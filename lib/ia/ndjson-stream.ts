/**
 * Consome stream NDJSON no formato {type:'token'|'done'|'error',...}.
 * Usado por /processos (parecer), análise previdenciária e telas similares.
 */

export type NdjsonStreamEvent =
  | { type: 'start' }
  | { type: 'token'; text: string }
  | { type: 'done'; stop_reason?: string | null }
  | { type: 'error'; message?: string }
  | { type: string; [key: string]: unknown }

export type NdjsonStreamResult = {
  text: string
  stopReason: string | null
  interrompida: boolean
}

/**
 * Lê Response com corpo NDJSON (ou texto legado) e acumula tokens.
 * onTexto recebe o acumulado a cada linha útil.
 */
export async function lerNdjsonStream(
  res: Response,
  onTexto?: (texto: string) => void,
): Promise<NdjsonStreamResult> {
  if (!res.body) {
    return { text: '', stopReason: null, interrompida: false }
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let acc = ''
  let buffer = ''
  let stopReason: string | null = null
  const contentType = res.headers.get('content-type') || ''
  const pareceNdjson =
    contentType.includes('ndjson') ||
    contentType.includes('json') ||
    contentType.includes('octet-stream')

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })

    if (!pareceNdjson && !buffer.includes('\n') && !buffer.trimStart().startsWith('{')) {
      // Texto puro legado — acumula direto
      continue
    }

    const lines = buffer.split('\n')
    buffer = lines.pop() || ''
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) continue
      let evt: NdjsonStreamEvent
      try {
        evt = JSON.parse(trimmed) as NdjsonStreamEvent
      } catch {
        acc += trimmed
        onTexto?.(acc)
        continue
      }
      if (evt.type === 'start') {
        continue
      } else if (evt.type === 'token' && typeof (evt as { text?: unknown }).text === 'string') {
        acc += (evt as { text: string }).text
        onTexto?.(acc)
      } else if (evt.type === 'done') {
        const stop = (evt as { stop_reason?: string | null }).stop_reason
        if (typeof stop === 'string' || stop === null) stopReason = stop ?? null
      } else if (evt.type === 'error') {
        const msg = String((evt as { message?: string }).message || 'Erro na IA')
        throw new Error(msg)
      }
    }
  }

  // Resto do buffer
  const rest = (buffer + decoder.decode()).trim()
  if (rest) {
    try {
      const evt = JSON.parse(rest) as NdjsonStreamEvent
      if (evt.type === 'start') {
        /* ignore */
      } else if (evt.type === 'token' && typeof (evt as { text?: unknown }).text === 'string') {
        acc += (evt as { text: string }).text
        onTexto?.(acc)
      } else if (evt.type === 'done') {
        const stop = (evt as { stop_reason?: string | null }).stop_reason
        if (typeof stop === 'string' || stop === null) stopReason = stop ?? null
      } else if (!pareceNdjson) {
        acc += rest
        onTexto?.(acc)
      }
    } catch {
      acc += rest
      onTexto?.(acc)
    }
  }

  return {
    text: acc,
    stopReason,
    interrompida: stopReason === 'max_tokens',
  }
}
