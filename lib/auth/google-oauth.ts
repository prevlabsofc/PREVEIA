/**
 * Google OAuth via Supabase Auth.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CONFIGURAÇÃO MANUAL (admin) — obrigatória antes do botão funcionar:
 *
 * 1. Google Cloud Console → APIs & Services → Credentials
 *    - Crie um OAuth 2.0 Client ID (tipo "Web application")
 *    - Authorized JavaScript origins: URL do app (ex.: https://seudominio.com
 *      e http://localhost:3000 em dev)
 *    - Authorized redirect URIs: URL de callback do Supabase
 *      (Auth → Providers → Google no painel, ou
 *      https://<project-ref>.supabase.co/auth/v1/callback)
 *
 * 2. Supabase Dashboard → Authentication → Providers → Google
 *    - Ative o provider
 *    - Cole o Client ID e o Client Secret do Google Cloud
 *    - NÃO coloque Client ID/Secret no código nem em variáveis NEXT_PUBLIC_
 *      (ficam só no painel Supabase / secrets do projeto)
 *
 * 3. Authentication → URL Configuration → Redirect URLs
 *    - Inclua: http://localhost:3000/auth/callback
 *    - Inclua: https://marple.com.br/auth/callback
 *    - (legado) /ia e /configuracoes?tab=seguranca se ainda usados
 * ─────────────────────────────────────────────────────────────────────────
 */

import type { SupabaseClient, User } from '@supabase/supabase-js'
import { fetchOwnLawyerProfile } from '@/lib/auth/lawyer-profile'
import { criarEscritorioParaDono } from '@/lib/criar-escritorio'
import { nomePadraoEscritorio } from '@/lib/escritorio'

export type GoogleOAuthOptions = {
  /** Caminho relativo pós-login, ex.: /convite/ABC123 ou /ia */
  next?: string
}

export const GOOGLE_OAUTH_ADMIN_HINT =
  'Login com Google ainda não está disponível. O administrador precisa configurar o provedor Google no painel do Supabase (Authentication → Providers → Google), com o Client ID e o Client Secret do Google Cloud.'

/** Mensagem amigável quando o provider não está habilitado / mal configurado. */
export function mensagemErroGoogleOAuth(error: { message?: string; code?: string; status?: number } | null | undefined): string {
  const msg = (error?.message || '').toLowerCase()
  const code = (error?.code || '').toLowerCase()

  if (
    msg.includes('provider is not enabled') ||
    msg.includes('unsupported provider') ||
    msg.includes('validation_failed') ||
    (msg.includes('oauth') && msg.includes('not enabled')) ||
    code === 'validation_failed' ||
    code === 'provider_disabled'
  ) {
    return GOOGLE_OAUTH_ADMIN_HINT
  }

  if (msg.includes('redirect') && (msg.includes('not allowed') || msg.includes('whitelist') || msg.includes('allow'))) {
    return 'A URL de redirecionamento não está autorizada. Peça ao administrador para adicioná-la em Authentication → URL Configuration no Supabase.'
  }

  return error?.message?.trim() || 'Não foi possível iniciar o login com Google. Tente novamente.'
}

function safeNextPath(next?: string | null): string | null {
  if (next == null || next === '') return null
  const n = next.trim()
  if (n.startsWith('/') && !n.startsWith('//')) return n
  return null
}

/**
 * Inicia OAuth Google via /auth/callback?next=...
 * Sem `next`: o callback resolve /dashboard (onboarding_done não bloqueia).
 * Com `next` interno (ex. /convite/CODIGO): respeitado — convidado não passa pela escolha.
 */
export async function signInWithGoogle(
  supabase: SupabaseClient,
  opts?: GoogleOAuthOptions,
) {
  const next = safeNextPath(opts?.next)
  const redirectTo = next
    ? `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`
    : `${window.location.origin}/auth/callback`

  // Credenciais: Auth → Providers → Google no painel Supabase (não no .env do Next).
  return supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
    },
  })
}

/** Vincula a identidade Google à conta já autenticada. */
export async function linkGoogleAccount(supabase: SupabaseClient) {
  // Credenciais: Auth → Providers → Google no painel Supabase (admin).
  return supabase.auth.linkIdentity({
    provider: 'google',
    options: {
      redirectTo: window.location.origin + '/configuracoes?tab=seguranca',
    },
  })
}

/** Cria perfil mínimo em `lawyers` quando o usuário entra pela 1ª vez via Google. */
export async function ensureLawyerProfileForOAuth(
  supabase: SupabaseClient,
  user: User,
): Promise<{ created: boolean; lawyer: Record<string, unknown> | null }> {
  const { data: existing, error: fetchErr } = await fetchOwnLawyerProfile(supabase, user)

  if (existing) {
    return { created: false, lawyer: existing }
  }

  if (fetchErr) {
    console.error('lawyers query:', null, fetchErr)
  }

  const meta = user.user_metadata || {}
  const name =
    (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta.name === 'string' && meta.name.trim()) ||
    (user.email ? user.email.split('@')[0] : 'Advogado')

  const rowBase = {
    id: user.id,
    name,
    email: user.email?.trim() || '',
    plan: 'trial',
    role: 'lawyer',
    trial_expires_at: new Date(Date.now() + 7 * 86400000).toISOString(),
    docs_limit: 5,
    docs_trial_used: 0,
    onboarding_done: true,
    // office_id preenchido abaixo via criarEscritorioParaDono (tabela offices).
    office_id: null as string | null,
    office_role: 'owner',
  }

  // Nunca cria OAuth como super admin; tenta gravar a flag boolean se a coluna existir.
  let inserted: Record<string, unknown> | null = null
  let error: { message: string; code?: string } | null = null

  {
    const first = await supabase
      .from('lawyers')
      .insert({ ...rowBase, is_super_admin: false })
      .select(
        'id, email, name, plan, role, trial_expires_at, docs_limit, docs_trial_used, onboarding_done, office_id, office_role, is_super_admin',
      )
      .single()
    inserted = first.data
    error = first.error
  }

  if (error && /is_super_admin/i.test(error.message || '')) {
    const retry = await supabase
      .from('lawyers')
      .insert(rowBase)
      .select(
        'id, email, name, plan, role, trial_expires_at, docs_limit, docs_trial_used, onboarding_done, office_id, office_role',
      )
      .single()
    inserted = retry.data
    error = retry.error
  }

  if (error) {
    // Corrida: outro request pode ter criado o perfil
    const { data: again } = await fetchOwnLawyerProfile(supabase, user)
    if (again) return { created: false, lawyer: again }
    console.error('ensureLawyerProfileForOAuth:', error.message)
    console.error('lawyers query:', null, error)
    return { created: false, lawyer: null }
  }

  if (inserted?.id) {
    const nomeGoogle = typeof inserted.name === 'string' ? inserted.name : name
    const { officeId, error: officeErr } = await criarEscritorioParaDono(
      supabase,
      {
        id: String(inserted.id),
        name: nomeGoogle,
        email: typeof inserted.email === 'string' ? inserted.email : null,
        office_name: nomePadraoEscritorio(nomeGoogle),
      },
      {
        tipo_atuacao: 'autonomo',
        onboarding_escritorio_concluido: false,
      },
    )
    if (officeErr) {
      console.error('ensureLawyerProfileForOAuth office:', officeErr)
    } else if (officeId) {
      inserted = {
        ...inserted,
        office_id: officeId,
        office_role: 'owner',
        // Sinal só desta sessão: layout manda à escolha Autônomo/Escritório.
        // Login seguinte não recria o perfil, então a flag não volta.
        _needs_onboarding_atuacao: true,
      }
    }
  }

  return { created: true, lawyer: inserted }
}
