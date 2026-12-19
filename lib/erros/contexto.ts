/**
 * Contexto seguro para relatórios de erro (LGPD: sem nomes, CPF, tokens, corpos).
 */

let versaoCache: string | null = null
let versaoPromise: Promise<string | null> | null = null

let identidade: { userId: string | null; officeId: string | null } = {
  userId: null,
  officeId: null,
}

export function definirIdentidadeErro(opts: {
  userId?: string | null
  officeId?: string | null
}): void {
  if (opts.userId !== undefined) identidade.userId = opts.userId
  if (opts.officeId !== undefined) identidade.officeId = opts.officeId
}

export function obterIdentidadeErro(): {
  userId: string | null
  officeId: string | null
} {
  return { ...identidade }
}

export function rotaSemQuery(url: string | null | undefined): string | null {
  if (!url) return null
  try {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      const u = new URL(url)
      return `${u.pathname}` || '/'
    }
    const path = url.split('?')[0]?.split('#')[0] || ''
    return path || null
  } catch {
    return String(url).split('?')[0]?.slice(0, 200) || null
  }
}

export function rotaTelaAtual(): string | null {
  if (typeof window === 'undefined') return null
  return window.location.pathname || '/'
}

/** HH:MM:SS no fuso de Brasília. */
export function horarioBrasiliaAgora(date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(date)
  } catch {
    return date.toISOString().slice(11, 19)
  }
}

export function navegadorResumo(): string | null {
  if (typeof navigator === 'undefined') return null
  const ua = navigator.userAgent || ''
  return ua.slice(0, 180) || null
}

export async function obterVersaoApp(): Promise<string | null> {
  if (versaoCache) return versaoCache
  if (typeof window === 'undefined') return null
  if (!versaoPromise) {
    versaoPromise = (async () => {
      try {
        const res = await fetch('/api/version', { credentials: 'include' })
        if (!res.ok) return null
        const data = (await res.json()) as { short?: string; version?: string }
        const short = data.short || (data.version ? data.version.slice(0, 7) : null)
        versaoCache = short
        return short
      } catch {
        return null
      } finally {
        versaoPromise = null
      }
    })()
  }
  return versaoPromise
}

export function obterVersaoAppSync(): string | null {
  return versaoCache
}

/** Resume mensagem técnica sem vazamento óbvio de PII. */
export function resumirMensagemTecnica(raw: unknown, max = 200): string {
  let s = ''
  if (raw == null) s = ''
  else if (typeof raw === 'string') s = raw
  else if (raw instanceof Error) s = raw.message || raw.name
  else if (typeof raw === 'object' && raw !== null && 'message' in raw) {
    s = String((raw as { message?: unknown }).message || '')
  } else s = String(raw)

  s = s
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[cpf]')
    .replace(/\b[\w.+-]+@[\w.-]+\.\w+\b/g, '[email]')
    .replace(/\bBearer\s+\S+/gi, '[token]')
    .replace(/\b(eyJ[\w-]+\.[\w-]+\.[\w-]+)\b/g, '[jwt]')
    .replace(/\s+/g, ' ')
    .trim()

  if (s.length > max) s = `${s.slice(0, max - 1)}…`
  return s
}
