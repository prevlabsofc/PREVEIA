/**
 * Avisos de sistema que migraram dos banners do dashboard para o sininho.
 * Persistência local (uma vez por usuário / ciência de termos).
 */

export const LEGAL_NOTICE_KEY = 'marple_legal_notice_v2026_12_10'
export const CADASTRO_NOTICE_DISMISS_PREFIX = 'marple_cadastro_notice_dismissed:'

/** Data ISO da atualização de Termos/Privacidade deste aviso. */
export const LEGAL_NOTICE_ATUALIZADO_EM = '2026-12-10T12:00:00.000Z'

export type SystemNotice = {
  id: string
  title: string
  body: string
  link?: string
  links?: { label: string; href: string }[]
  kind: 'legal' | 'cadastro'
  created_at: string
}

/**
 * Conta criada depois da atualização dos Termos não recebe o aviso.
 * `createdAt` = lawyers.created_at (ou auth.users.created_at).
 */
export function legalNoticeAplicaParaConta(createdAt?: string | null): boolean {
  if (!createdAt) return true
  const t = Date.parse(createdAt)
  if (!Number.isFinite(t)) return true
  return t < Date.parse(LEGAL_NOTICE_ATUALIZADO_EM)
}

export function legalNoticePendente(createdAt?: string | null): boolean {
  if (!legalNoticeAplicaParaConta(createdAt)) return false
  try {
    return localStorage.getItem(LEGAL_NOTICE_KEY) !== '1'
  } catch {
    return false
  }
}

export function marcarLegalNoticeVisto(): void {
  try {
    localStorage.setItem(LEGAL_NOTICE_KEY, '1')
  } catch {
    /* ignore */
  }
}

export function cadastroNoticeDismissed(userId: string): boolean {
  try {
    return localStorage.getItem(`${CADASTRO_NOTICE_DISMISS_PREFIX}${userId}`) === '1'
  } catch {
    return false
  }
}

export function dismissCadastroNotice(userId: string): void {
  try {
    localStorage.setItem(`${CADASTRO_NOTICE_DISMISS_PREFIX}${userId}`, '1')
  } catch {
    /* ignore */
  }
}

export function buildLegalNotice(): SystemNotice {
  return {
    id: 'system:legal-v2026-12-10',
    title: 'Atualizamos Termos e Privacidade',
    body: 'Incluímos detalhes sobre cookies, operadores de dados e seus direitos.',
    links: [
      { label: 'Termos', href: '/termos' },
      { label: 'Privacidade', href: '/privacidade' },
    ],
    kind: 'legal',
    created_at: LEGAL_NOTICE_ATUALIZADO_EM,
  }
}

export function buildCadastroNotice(faltam: string[], href: string): SystemNotice {
  const detalhe = faltam.slice(0, 2).join(', ')
  return {
    id: 'system:cadastro-incompleto',
    title: 'Complete seu perfil',
    body: detalhe ? `Falta: ${detalhe}` : 'Seu perfil ainda está incompleto.',
    link: href,
    kind: 'cadastro',
    created_at: new Date().toISOString(),
  }
}
