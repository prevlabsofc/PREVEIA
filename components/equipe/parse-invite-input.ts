/**
 * Aceita URL completa, path /convite/CODIGO, query ?convite=/?invite=, ou só o código.
 */
export function parseInviteInput(
  raw: string,
): { ok: true; token: string } | { ok: false; erro: string } {
  const trimmed = raw.trim()
  if (!trimmed) {
    return { ok: false, erro: 'Cole o link ou o código do convite.' }
  }

  // Só o código (sem URL)
  if (/^[A-Za-z0-9_-]{4,64}$/.test(trimmed) && !trimmed.includes('/') && !trimmed.includes('?')) {
    return { ok: true, token: trimmed }
  }

  let candidate = trimmed
  if (!/^https?:\/\//i.test(candidate) && !candidate.startsWith('/') && !candidate.includes('://')) {
    if (candidate.includes('?') || candidate.includes('/')) {
      if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(candidate.split(/[/?#]/)[0] || '')) {
        candidate = `https://${candidate}`
      } else {
        candidate = `/${candidate}`
      }
    } else {
      return { ok: false, erro: 'Use o link (/convite/CODIGO) ou apenas o código.' }
    }
  }

  try {
    const base = typeof window !== 'undefined' ? window.location.origin : 'https://marple.com.br'
    const parsed = new URL(candidate, base)
    const path = parsed.pathname.replace(/\/+$/, '')
    const pathLower = path.toLowerCase()

    // /convite/CODIGO
    const conviteMatch = path.match(/\/convite\/([^/]+)$/i)
    if (conviteMatch?.[1]) {
      return { ok: true, token: decodeURIComponent(conviteMatch[1]).trim() }
    }

    const pathOk =
      pathLower.endsWith('/onboarding') ||
      pathLower.endsWith('/registro') ||
      pathLower === '/onboarding' ||
      pathLower === '/registro'
    if (pathOk) {
      const token = (
        parsed.searchParams.get('invite') ||
        parsed.searchParams.get('convite') ||
        ''
      ).trim()
      if (token) return { ok: true, token }
    }

    // Query em qualquer path
    const q =
      parsed.searchParams.get('invite') ||
      parsed.searchParams.get('convite') ||
      ''
    if (q.trim()) return { ok: true, token: q.trim() }

    return {
      ok: false,
      erro: 'Link inválido. Use marple.com.br/convite/CODIGO ou só o código.',
    }
  } catch {
    return { ok: false, erro: 'Não foi possível ler esse link.' }
  }
}

/** @deprecated use parseInviteInput — mantido para compat. */
export function parseInviteLink(raw: string) {
  return parseInviteInput(raw)
}
