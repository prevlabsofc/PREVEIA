/**
 * Chamadas à lógica de petição compartilhada (handlers em lib/peticao/*-server).
 * Não importa arquivos route de app/api.
 */

import 'server-only'

import { handleAjustarTrechoPeticao } from '@/lib/peticao/ajustar-trecho-server'
import { handlePeticaoAssistente } from '@/lib/peticao/assistente-server'
import { handleAvaliarPeticao } from '@/lib/peticao/avaliar-server'
import { handleGerarDocumento } from '@/lib/peticao/gerar-documento-server'
import type { ChatAcoesSupabase } from '@/lib/chat-acoes/tipos'

export async function tokenDaSessao(
  supabase: ChatAcoesSupabase,
): Promise<string | null> {
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session?.access_token) return null
  return data.session.access_token
}

function requestComBearer(
  path: string,
  token: string,
  body: Record<string, unknown>,
): Request {
  return new Request(`http://chat-acoes.local${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  })
}

type RotaPeticao =
  | '/api/peticao-assistente'
  | '/api/peticao-avaliar'
  | '/api/peticao-ajustar-trecho'

const HANDLERS_JSON: Record<
  RotaPeticao,
  (req: Request) => Promise<Response>
> = {
  '/api/peticao-assistente': handlePeticaoAssistente,
  '/api/peticao-avaliar': handleAvaliarPeticao,
  '/api/peticao-ajustar-trecho': handleAjustarTrechoPeticao,
}

export async function chamarRotaPeticaoJson<T>(opts: {
  supabase: ChatAcoesSupabase
  path: RotaPeticao
  body: Record<string, unknown>
}): Promise<{ ok: true; data: T } | { ok: false; status: number; mensagem: string }> {
  const token = await tokenDaSessao(opts.supabase)
  if (!token) {
    return { ok: false, status: 401, mensagem: 'Sessão expirada. Faça login de novo.' }
  }

  const handler = HANDLERS_JSON[opts.path]
  let res: Response
  try {
    res = await handler(requestComBearer(opts.path, token, opts.body))
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Falha interna'
    return { ok: false, status: 502, mensagem: `Não foi possível chamar ${opts.path}: ${msg}` }
  }

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (!res.ok) {
    const mensagem = String(
      data.error || data.message || data.erro || `Erro HTTP ${res.status}`,
    )
    return { ok: false, status: res.status, mensagem }
  }
  return { ok: true, data: data as T }
}

export type EventoGerarDocumento =
  | { type: 'progress'; stage?: string; label?: string }
  | { type: 'token'; text?: string }
  | {
      type: 'done'
      documentId?: string | null
      title?: string | null
      memoriaAviso?: string | null
    }
  | {
      type: 'error'
      message?: string
      codigo?: string
      tipo?: string
      usado?: number
      limite?: number
      label?: string
    }

/** Consome o stream NDJSON de handleGerarDocumento. */
export async function chamarGerarDocumento(opts: {
  supabase: ChatAcoesSupabase
  body: Record<string, unknown>
}): Promise<
  | {
      ok: true
      documentId: string | null
      title: string | null
      texto: string
      memoriaAviso: string | null
    }
  | { ok: false; mensagem: string; codigo?: string }
> {
  const token = await tokenDaSessao(opts.supabase)
  if (!token) {
    return { ok: false, mensagem: 'Sessão expirada. Faça login de novo.', codigo: 'unauthorized' }
  }

  let res: Response
  try {
    res = await handleGerarDocumento(
      requestComBearer('/api/gerar-documento', token, opts.body),
    )
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Falha interna'
    return { ok: false, mensagem: `Falha ao gerar petição: ${msg}` }
  }

  if (!res.ok || !res.body) {
    const err = (await res.json().catch(() => ({}))) as Record<string, unknown>
    return {
      ok: false,
      mensagem: String(err.message || err.error || err.erro || `Erro HTTP ${res.status}`),
      codigo: err.codigo ? String(err.codigo) : undefined,
    }
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let texto = ''
  let documentId: string | null = null
  let title: string | null = null
  let memoriaAviso: string | null = null

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() || ''

    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) continue
      let evt: EventoGerarDocumento
      try {
        evt = JSON.parse(trimmed) as EventoGerarDocumento
      } catch {
        texto += trimmed
        continue
      }
      if (evt.type === 'token' && typeof evt.text === 'string') {
        texto += evt.text
      } else if (evt.type === 'done') {
        if (evt.documentId) documentId = String(evt.documentId)
        if (evt.title) title = String(evt.title)
        if (evt.memoriaAviso) memoriaAviso = String(evt.memoriaAviso)
      } else if (evt.type === 'error') {
        return {
          ok: false,
          mensagem: String(evt.message || evt.codigo || 'Erro na geração'),
          codigo: evt.codigo ? String(evt.codigo) : undefined,
        }
      }
    }
  }

  const idMatch = texto.match(/\[DOCUMENT_ID\]\s*([a-f0-9-]+)/i)
  if (!documentId && idMatch?.[1]) documentId = idMatch[1]

  return { ok: true, documentId, title, texto, memoriaAviso }
}
