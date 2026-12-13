/**
 * Contagem de falhas de login para exigir Turnstile (SEC-2).
 */

import { tryCreateAdminClient } from '@/lib/supabase/admin'
import { LOGIN_FALHAS_ANTES_TURNSTILE } from '@/lib/seguranca/constantes'
import { registrarSegurancaEvento } from '@/lib/seguranca/eventos'

function normEmail(email: string): string {
  return String(email || '').trim().toLowerCase()
}

export async function registrarLoginFalha(opts: {
  email: string
  ip: string
}): Promise<{ tentativas: number; exigeTurnstile: boolean }> {
  const admin = tryCreateAdminClient()
  const email = normEmail(opts.email)
  const ip = (opts.ip || 'unknown').slice(0, 64)
  if (!admin || !email) {
    return { tentativas: 1, exigeTurnstile: false }
  }

  const { data: row } = await admin
    .from('login_falhas')
    .select('tentativas')
    .eq('email_norm', email)
    .eq('ip', ip)
    .maybeSingle()

  const atual = (Number(row?.tentativas) || 0) + 1

  if (row) {
    await admin
      .from('login_falhas')
      .update({ tentativas: atual, ultima_em: new Date().toISOString() })
      .eq('email_norm', email)
      .eq('ip', ip)
  } else {
    await admin.from('login_falhas').insert({
      email_norm: email,
      ip,
      tentativas: 1,
    })
  }

  void registrarSegurancaEvento({
    tipo: 'login_falha',
    severidade: atual >= LOGIN_FALHAS_ANTES_TURNSTILE ? 'alto' : 'aviso',
    ip,
    detalhe: { email_norm: email, tentativas: atual },
  })

  return {
    tentativas: atual,
    exigeTurnstile: atual >= LOGIN_FALHAS_ANTES_TURNSTILE,
  }
}

export async function limparLoginFalhas(opts: {
  email: string
  ip: string
}): Promise<void> {
  const admin = tryCreateAdminClient()
  if (!admin) return
  const email = normEmail(opts.email)
  const ip = (opts.ip || 'unknown').slice(0, 64)
  await admin
    .from('login_falhas')
    .delete()
    .eq('email_norm', email)
    .eq('ip', ip)
}

export async function exigeTurnstileLogin(opts: {
  email: string
  ip: string
}): Promise<boolean> {
  const admin = tryCreateAdminClient()
  if (!admin) return false
  const email = normEmail(opts.email)
  const ip = (opts.ip || 'unknown').slice(0, 64)
  const { data } = await admin
    .from('login_falhas')
    .select('tentativas, ultima_em')
    .eq('email_norm', email)
    .eq('ip', ip)
    .maybeSingle()

  if (!data) return false
  // Expira falhas após 1h
  const ultima = new Date(String(data.ultima_em)).getTime()
  if (Date.now() - ultima > 60 * 60 * 1000) {
    await limparLoginFalhas(opts)
    return false
  }
  return Number(data.tentativas) >= LOGIN_FALHAS_ANTES_TURNSTILE
}
