/**
 * Avisos de sistema que migraram dos banners do dashboard para o sininho.
 * Persistência local (uma vez por usuário / ciência de termos).
 */

export const LEGAL_NOTICE_KEY = 'marple_legal_notice_v2026_12_10'
export const CADASTRO_NOTICE_DISMISS_PREFIX = 'marple_cadastro_notice_dismissed:'

export type SystemNotice = {
  id: string
  title: string
  body: string
  link?: string
  links?: { label: string; href: string }[]
  kind: 'legal' | 'cadastro'
  created_at: string
}

export function legalNoticePendente(): boolean {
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
    created_at: '2026-12-10T12:00:00.000Z',
  }
}

export function buildCadastroNotice(faltam: string[], href: string): SystemNotice {
  const detalhe = faltam.slice(0, 2).join(', ')
  return {
    id: 'system:cadastro-incompleto',
    title: 'Complete seu cadastro',
    body: detalhe ? `Falta: ${detalhe}` : 'Seu perfil ainda está incompleto.',
    link: href,
    kind: 'cadastro',
    created_at: new Date().toISOString(),
  }
}
