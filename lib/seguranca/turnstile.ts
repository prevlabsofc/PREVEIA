/**
 * Cloudflare Turnstile — verificação server-side (SEC-2).
 * Sem TURNSTILE_SECRET_KEY / NEXT_PUBLIC_TURNSTILE_SITE_KEY: desativado (log aviso).
 */

import { registrarSegurancaEvento } from '@/lib/seguranca/eventos'

let avisoDesativadoLogado = false

export function turnstileSiteKey(): string | null {
  const k = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim()
  return k || null
}

export function turnstileAtivo(): boolean {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim()
  const site = turnstileSiteKey()
  if (!secret || !site) {
    if (!avisoDesativadoLogado) {
      avisoDesativadoLogado = true
      console.warn(
        '[seguranca] Turnstile desativado: defina TURNSTILE_SECRET_KEY e NEXT_PUBLIC_TURNSTILE_SITE_KEY',
      )
    }
    return false
  }
  return true
}

export type TurnstileResult =
  | { ok: true; skipped: boolean }
  | { ok: false; codigo: 'turnstile_obrigatorio' | 'turnstile_invalido'; message: string }

/**
 * Valida token Turnstile. Se desativado, retorna ok/skipped.
 * Se ativo e token ausente/inválido → falha.
 */
export async function verificarTurnstile(opts: {
  token: string | null | undefined
  ip?: string | null
  obrigatorio?: boolean
  rota?: string | null
  userId?: string | null
}): Promise<TurnstileResult> {
  if (!turnstileAtivo()) {
    return { ok: true, skipped: true }
  }

  const token = String(opts.token || '').trim()
  if (!token) {
    if (opts.obrigatorio === false) return { ok: true, skipped: true }
    void registrarSegurancaEvento({
      tipo: 'turnstile_falha',
      severidade: 'aviso',
      ip: opts.ip,
      userId: opts.userId,
      rota: opts.rota,
      detalhe: { motivo: 'ausente' },
    })
    return {
      ok: false,
      codigo: 'turnstile_obrigatorio',
      message: 'Confirme que você não é um robô e tente novamente.',
    }
  }

  const secret = process.env.TURNSTILE_SECRET_KEY!.trim()
  try {
    const body = new URLSearchParams()
    body.set('secret', secret)
    body.set('response', token)
    if (opts.ip && opts.ip !== 'unknown') body.set('remoteip', opts.ip)

    const res = await fetch(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
      },
    )
    const data = (await res.json()) as { success?: boolean; 'error-codes'?: string[] }
    if (!data.success) {
      void registrarSegurancaEvento({
        tipo: 'turnstile_falha',
        severidade: 'aviso',
        ip: opts.ip,
        userId: opts.userId,
        rota: opts.rota,
        detalhe: { error_codes: data['error-codes'] || [] },
      })
      return {
        ok: false,
        codigo: 'turnstile_invalido',
        message: 'Verificação de segurança falhou. Tente novamente.',
      }
    }
    return { ok: true, skipped: false }
  } catch (e) {
    console.error(
      '[seguranca] Turnstile verify error',
      e instanceof Error ? e.message : e,
    )
    // Em falha de rede: não bloquear se não for obrigatório estrito
    if (opts.obrigatorio === false) return { ok: true, skipped: true }
    return {
      ok: false,
      codigo: 'turnstile_invalido',
      message: 'Não foi possível validar a verificação. Tente novamente.',
    }
  }
}
