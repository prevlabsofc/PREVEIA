/**
 * Rascunho curto de formulário entre Marple IA → Gerar peça.
 * Só o id vai na URL; dados pessoais ficam no sessionStorage.
 */

const PREFIX = 'marple:ia-rascunho:'
const PENDING_OPEN_KEY = 'marple:pending-open-agent'

export type RascunhoFormIa = {
  dados: Record<string, string>
  clienteId: string | null
  agentKey: string
  savedAt: string
}

export type PendingOpenAgent = {
  agentKey: string
  rascunhoId: string | null
  savedAt: string
}

/** Intenção de abrir agente após navegação (sobrevive a remount / limpeza de query). */
export function marcarPendingOpenAgent(
  agentKey: string,
  rascunhoId: string | null,
): void {
  try {
    const body: PendingOpenAgent = {
      agentKey: String(agentKey || '').trim(),
      rascunhoId: rascunhoId ? String(rascunhoId).trim() : null,
      savedAt: new Date().toISOString(),
    }
    if (!body.agentKey) return
    sessionStorage.setItem(PENDING_OPEN_KEY, JSON.stringify(body))
  } catch {
    /* private mode */
  }
}

/** Lê e remove a intenção pendente (consumo único). */
export function consumirPendingOpenAgent(): PendingOpenAgent | null {
  try {
    const raw = sessionStorage.getItem(PENDING_OPEN_KEY)
    sessionStorage.removeItem(PENDING_OPEN_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
    const obj = parsed as Record<string, unknown>
    const agentKey = String(obj.agentKey || '').trim()
    if (!agentKey) return null
    const rascunhoId = obj.rascunhoId == null ? null : String(obj.rascunhoId).trim()
    return {
      agentKey,
      rascunhoId: rascunhoId || null,
      savedAt: String(obj.savedAt || ''),
    }
  } catch {
    return null
  }
}

function idCurto(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID().replace(/-/g, '').slice(0, 10)
    }
  } catch {
    /* ignore */
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

/** Grava rascunho e devolve id curto (sem PII). */
export function salvarRascunhoFormIa(
  payload: Omit<RascunhoFormIa, 'savedAt'> & { savedAt?: string },
): string | null {
  const id = idCurto()
  try {
    const body: RascunhoFormIa = {
      dados: payload.dados,
      clienteId: payload.clienteId ?? null,
      agentKey: payload.agentKey,
      savedAt: payload.savedAt || new Date().toISOString(),
    }
    sessionStorage.setItem(`${PREFIX}${id}`, JSON.stringify(body))
    return id
  } catch {
    return null
  }
}

function parseRascunhoRaw(raw: string | null): RascunhoFormIa | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
    const obj = parsed as Record<string, unknown>
    const dados =
      obj.dados && typeof obj.dados === 'object' && !Array.isArray(obj.dados)
        ? Object.fromEntries(
            Object.entries(obj.dados as Record<string, unknown>).map(([k, v]) => [
              k,
              v == null ? '' : String(v),
            ]),
          )
        : {}
    return {
      dados,
      clienteId: obj.clienteId == null ? null : String(obj.clienteId),
      agentKey: String(obj.agentKey || ''),
      savedAt: String(obj.savedAt || ''),
    }
  } catch {
    return null
  }
}

/** Lê o rascunho sem remover (útil se a página remonta antes do form estabilizar). */
export function lerRascunhoFormIa(id: string): RascunhoFormIa | null {
  const key = String(id || '').trim()
  if (!key || key.length > 32) return null
  try {
    return parseRascunhoRaw(sessionStorage.getItem(`${PREFIX}${key}`))
  } catch {
    return null
  }
}

/** Lê e remove o rascunho (consumo único). */
export function consumirRascunhoFormIa(id: string): RascunhoFormIa | null {
  const key = String(id || '').trim()
  if (!key || key.length > 32) return null
  try {
    const raw = sessionStorage.getItem(`${PREFIX}${key}`)
    sessionStorage.removeItem(`${PREFIX}${key}`)
    return parseRascunhoRaw(raw)
  } catch {
    return null
  }
}

export function limparRascunhoFormIa(id: string): void {
  const key = String(id || '').trim()
  if (!key || key.length > 32) return
  try {
    sessionStorage.removeItem(`${PREFIX}${key}`)
  } catch {
    /* ignore */
  }
}
