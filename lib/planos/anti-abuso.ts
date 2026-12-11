/**
 * Anti-abuso do teste grátis e limites por chamada (anexos, taxa de mensagens).
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import {
  LIMITES_CHAMADA,
  horaAtualUtcBucket,
  limitesDoPlano,
  normalizarPlano,
} from '@/lib/planos/limites'

/** Domínios descartáveis conhecidos (lista enxuta + extensível). */
const EMAILS_DESCARTAVEIS = new Set(
  [
    'mailinator.com',
    'guerrillamail.com',
    'guerrillamailblock.com',
    'sharklasers.com',
    'grr.la',
    'guerrillamail.info',
    'guerrillamail.biz',
    'guerrillamail.de',
    'guerrillamail.net',
    'spam4.me',
    'trashmail.com',
    'trashmail.me',
    'trashmail.net',
    'tempmail.com',
    'temp-mail.org',
    'temp-mail.io',
    'tmpmail.org',
    'tmpmail.net',
    '10minutemail.com',
    '10minutemail.net',
    'yopmail.com',
    'yopmail.fr',
    'discard.email',
    'discardmail.com',
    'mailnesia.com',
    'maildrop.cc',
    'getnada.com',
    'emailondeck.com',
    'throwaway.email',
    'fakeinbox.com',
    'mohmal.com',
    'tempail.com',
    'tempr.email',
    'dispostable.com',
    'mailcatch.com',
    'inboxkitten.com',
    'mailsac.com',
    'mailnull.com',
    'spamgourmet.com',
    'mintemail.com',
    'mytemp.email',
    'tempinbox.com',
    'burnermail.io',
  ].map((d) => d.toLowerCase()),
)

function adminClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  return createClient(url, key, { auth: { persistSession: false } })
}

export function dominioEmail(email: string): string {
  const parts = String(email || '')
    .trim()
    .toLowerCase()
    .split('@')
  return parts.length === 2 ? parts[1]! : ''
}

export function ehEmailDescartavel(email: string): boolean {
  const dom = dominioEmail(email)
  if (!dom) return false
  if (EMAILS_DESCARTAVEIS.has(dom)) return true
  // Padrões comuns: tempmail.*, trashmail.*, etc.
  return /^(temp|trash|fake|spam|discard|throwaway|guerrilla)/i.test(
    dom.split('.')[0] || '',
  )
}

export function ipDaRequisicao(req: Request): string {
  const xf = req.headers.get('x-forwarded-for') || ''
  const first = xf.split(',')[0]?.trim()
  if (first) return first.slice(0, 64)
  const real = req.headers.get('x-real-ip')?.trim()
  if (real) return real.slice(0, 64)
  return 'unknown'
}

/** Exige e-mail confirmado no Auth antes da 1ª petição (e demais cotas de IA no trial). */
export async function emailConfirmado(
  userId: string,
): Promise<{ ok: boolean; email?: string }> {
  const supabase = adminClient()
  if (!supabase) return { ok: true } // sem service role: não bloquear em dev
  try {
    const { data, error } = await supabase.auth.admin.getUserById(userId)
    if (error || !data?.user) return { ok: false }
    const u = data.user
    const confirmed =
      Boolean(u.email_confirmed_at) ||
      Boolean((u as { confirmed_at?: string }).confirmed_at)
    return { ok: confirmed, email: u.email ?? undefined }
  } catch {
    return { ok: false }
  }
}

/**
 * Limita 2 contas de teste por IP por mês calendário.
 * Chamar no registro (após criar usuário) e opcionalmente na 1ª petição.
 */
export async function registrarOuChecarTrialIp(opts: {
  ip: string
  userId: string
  /** Se true, só consulta sem inserir. */
  apenasChecar?: boolean
}): Promise<{ ok: boolean; usados: number; limite: number }> {
  const limite = 2
  const ip = (opts.ip || 'unknown').slice(0, 64)
  if (ip === 'unknown' || ip === '127.0.0.1' || ip === '::1') {
    // Localhost / desconhecido: não bloqueia (dev / proxies mal configurados).
    return { ok: true, usados: 0, limite }
  }

  const supabase = adminClient()
  if (!supabase) return { ok: true, usados: 0, limite }

  const inicioMes = new Date()
  inicioMes.setUTCDate(1)
  inicioMes.setUTCHours(0, 0, 0, 0)

  const { data: rows } = await supabase
    .from('trial_signup_ips')
    .select('id, user_id')
    .eq('ip', ip)
    .gte('created_at', inicioMes.toISOString())

  const usados = rows?.length ?? 0
  const jaRegistrado = (rows || []).some((r) => r.user_id === opts.userId)

  if (jaRegistrado) return { ok: true, usados, limite }
  if (usados >= limite) return { ok: false, usados, limite }

  if (opts.apenasChecar) return { ok: true, usados, limite }

  const periodo = `${inicioMes.getUTCFullYear()}-${String(inicioMes.getUTCMonth() + 1).padStart(2, '0')}`
  const { error } = await supabase.from('trial_signup_ips').insert({
    ip,
    user_id: opts.userId,
    periodo,
  })
  if (error) {
    // Unique race: recontar
    const { count } = await supabase
      .from('trial_signup_ips')
      .select('id', { count: 'exact', head: true })
      .eq('ip', ip)
      .gte('created_at', inicioMes.toISOString())
    const n = count ?? usados + 1
    return { ok: n <= limite, usados: n, limite }
  }
  return { ok: true, usados: usados + 1, limite }
}

/**
 * 30 mensagens/hora por usuário (contador atômico no banco).
 * Fallback em memória só se o RPC/tabela ainda não existir.
 */
export async function checarRateMensagensUsuario(
  userId: string,
): Promise<boolean> {
  const limite = LIMITES_CHAMADA.maxMensagensPorHora
  const supabase = adminClient()
  if (!supabase) return true

  const hora = horaAtualUtcBucket()
  const { data, error } = await supabase.rpc('consumir_rate_mensagens_hora', {
    p_user_id: userId,
    p_hora: hora,
    p_limite: limite,
  })

  if (!error && data && typeof data === 'object') {
    return Boolean((data as { ok?: boolean }).ok)
  }

  // Fallback pré-migration: contagem direta na tabela
  const { data: row } = await supabase
    .from('cota_rate_hora')
    .select('contagem')
    .eq('user_id', userId)
    .eq('hora', hora)
    .maybeSingle()

  const atual = Number(row?.contagem) || 0
  if (atual >= limite) return false

  if (!row) {
    const { error: insErr } = await supabase.from('cota_rate_hora').insert({
      user_id: userId,
      hora,
      contagem: 1,
    })
    if (insErr) {
      // Race: tenta update
      const { data: upd } = await supabase
        .from('cota_rate_hora')
        .update({ contagem: atual + 1 })
        .eq('user_id', userId)
        .eq('hora', hora)
        .lt('contagem', limite)
        .select('contagem')
        .maybeSingle()
      return Boolean(upd)
    }
    return true
  }

  const { data: upd } = await supabase
    .from('cota_rate_hora')
    .update({ contagem: atual + 1 })
    .eq('user_id', userId)
    .eq('hora', hora)
    .eq('contagem', atual)
    .select('contagem')
    .maybeSingle()

  return Boolean(upd)
}

export function validarAnexosMensagem(opts: {
  plan: string | null | undefined
  arquivos: { size: number; name?: string }[]
}): { ok: true } | { ok: false; codigo: string; message: string } {
  const limites = limitesDoPlano(opts.plan)
  const files = opts.arquivos || []
  if (files.length > LIMITES_CHAMADA.maxAnexosPorMensagem) {
    return {
      ok: false,
      codigo: 'muitos_anexos',
      message: `Máximo de ${LIMITES_CHAMADA.maxAnexosPorMensagem} anexos por mensagem. Divida o envio.`,
    }
  }
  for (const f of files) {
    if (f.size > limites.anexoMaxBytes) {
      const mb = Math.round(limites.anexoMaxBytes / (1024 * 1024))
      return {
        ok: false,
        codigo: 'anexo_grande',
        message: `Anexo maior que ${mb} MB no seu plano. Divida o PDF ou faça upgrade.`,
      }
    }
  }
  return { ok: true }
}

export function validarPdfPaginasETamanho(opts: {
  plan: string | null | undefined
  sizeBytes: number
  pages?: number | null
}): { ok: true } | { ok: false; codigo: string; message: string } {
  const limites = limitesDoPlano(opts.plan)
  const maxBytes = Math.min(
    limites.anexoMaxBytes,
    LIMITES_CHAMADA.anexoMaxBytesPago,
  )
  if (opts.sizeBytes > maxBytes) {
    const mb = Math.round(maxBytes / (1024 * 1024))
    return {
      ok: false,
      codigo: 'anexo_grande',
      message: `PDF acima de ${mb} MB. Divida o arquivo em partes menores.`,
    }
  }
  if (
    opts.pages != null &&
    opts.pages > LIMITES_CHAMADA.maxPaginasPdf
  ) {
    return {
      ok: false,
      codigo: 'pdf_muitas_paginas',
      message: `PDF com mais de ${LIMITES_CHAMADA.maxPaginasPdf} páginas. Divida o documento.`,
    }
  }
  return { ok: true }
}

export function modeloChatParaPlano(plan: string | null | undefined): 'haiku' | 'padrao' {
  // Teste grátis: chat sempre Haiku (custo baixo).
  return normalizarPlano(plan) === 'trial' ? 'haiku' : 'padrao'
}
