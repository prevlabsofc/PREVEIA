/**
 * Helpers de UI / navegação para cadastro incompleto (modal, card, deep-link, snooze).
 */

import type { ProgressoCadastro } from '@/lib/cadastro-progresso'

export const CADASTRO_MODAL_SESSION_KEY = 'marple_cadastro_modal_session_shown'
export const CADASTRO_MODAL_SNOOZE_KEY = 'marple_cadastro_modal_snooze_until'
export const CADASTRO_RETURN_KEY = 'marple_cadastro_return_to'
export const CADASTRO_JUST_COMPLETED_KEY = 'marple_cadastro_just_completed'

const SNOOZE_MS = 24 * 60 * 60 * 1000

/** Campos cujo deep-link aponta para a etapa do escritório. */
export function pendenteEhEscritorio(id: string): boolean {
  return id === 'nome_escritorio' || id === 'endereco' || id === 'email_intimacao'
}

export function faltaSoEscritorio(progresso: ProgressoCadastro): boolean {
  if (progresso.completo || progresso.pendentes.length === 0) return false
  return progresso.pendentes.every((p) => pendenteEhEscritorio(p.id))
}

export function faltaEscritorioNome(progresso: ProgressoCadastro): boolean {
  return progresso.pendentes.some((p) => p.id === 'nome_escritorio')
}

export function listaFaltantes(progresso: ProgressoCadastro, max = 4): string {
  const labels = progresso.pendentes.slice(0, max).map((p) => p.label)
  const resto = progresso.pendentes.length - labels.length
  if (!labels.length) return ''
  return resto > 0 ? `${labels.join(', ')} e mais ${resto}` : labels.join(', ')
}

export function hrefCompletarCadastro(
  progresso: ProgressoCadastro,
  opts?: { returnTo?: string | null },
): string {
  const base = progresso.pendentes[0]?.href || '/institucional?tab=escritorio'
  const url = new URL(base, 'http://local')
  if (opts?.returnTo) {
    url.searchParams.set('returnTo', opts.returnTo)
  }
  return `${url.pathname}${url.search}`
}

export function caminhosSemModalCadastro(pathname: string | null | undefined): boolean {
  if (!pathname) return false
  return (
    pathname.startsWith('/checkout') ||
    pathname.startsWith('/convite') ||
    pathname.startsWith('/auth') ||
    pathname.startsWith('/login') ||
    pathname.startsWith('/registro')
  )
}

export function modalCadastroJaMostradoNaSessao(): boolean {
  try {
    return sessionStorage.getItem(CADASTRO_MODAL_SESSION_KEY) === '1'
  } catch {
    return false
  }
}

export function marcarModalCadastroMostradoNaSessao(): void {
  try {
    sessionStorage.setItem(CADASTRO_MODAL_SESSION_KEY, '1')
  } catch {
    /* ignore */
  }
}

export function modalCadastroEmSnooze(): boolean {
  try {
    const raw = localStorage.getItem(CADASTRO_MODAL_SNOOZE_KEY)
    if (!raw) return false
    const until = Number(raw)
    if (!Number.isFinite(until)) return false
    return Date.now() < until
  } catch {
    return false
  }
}

export function snoozeModalCadastro24h(): void {
  try {
    localStorage.setItem(CADASTRO_MODAL_SNOOZE_KEY, String(Date.now() + SNOOZE_MS))
    sessionStorage.setItem(CADASTRO_MODAL_SESSION_KEY, '1')
  } catch {
    /* ignore */
  }
}

export function limparSnoozeModalCadastro(): void {
  try {
    localStorage.removeItem(CADASTRO_MODAL_SNOOZE_KEY)
  } catch {
    /* ignore */
  }
}

export function salvarRetornoCadastro(path: string): void {
  try {
    if (!path || path.startsWith('/institucional') || path.startsWith('/configuracoes')) return
    sessionStorage.setItem(CADASTRO_RETURN_KEY, path)
  } catch {
    /* ignore */
  }
}

export function lerRetornoCadastro(): string | null {
  try {
    return sessionStorage.getItem(CADASTRO_RETURN_KEY)
  } catch {
    return null
  }
}

export function limparRetornoCadastro(): void {
  try {
    sessionStorage.removeItem(CADASTRO_RETURN_KEY)
  } catch {
    /* ignore */
  }
}

export function marcarCadastroRecemCompleto(): void {
  try {
    sessionStorage.setItem(CADASTRO_JUST_COMPLETED_KEY, '1')
  } catch {
    /* ignore */
  }
}

export function consumirCadastroRecemCompleto(): boolean {
  try {
    if (sessionStorage.getItem(CADASTRO_JUST_COMPLETED_KEY) !== '1') return false
    sessionStorage.removeItem(CADASTRO_JUST_COMPLETED_KEY)
    return true
  } catch {
    return false
  }
}

export function deveAbrirModalCadastro(opts: {
  completo: boolean
  pathname: string | null | undefined
  forcar?: boolean
}): boolean {
  if (opts.completo) return false
  if (caminhosSemModalCadastro(opts.pathname)) return false
  if (opts.forcar) return true
  if (modalCadastroJaMostradoNaSessao()) return false
  if (modalCadastroEmSnooze()) return false
  return true
}
