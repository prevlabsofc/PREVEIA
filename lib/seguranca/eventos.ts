/**
 * Registro de eventos de segurança (SEC-2).
 */

import { tryCreateAdminClient } from '@/lib/supabase/admin'
import type { Json } from '@/lib/supabase/database.types'

export type SegurancaEventoTipo =
  | 'rate_limit_429'
  | 'login_falha'
  | 'login_bloqueio'
  | 'webhook_invalido'
  | 'turnstile_falha'
  | 'email_descartavel'
  | 'trial_bloqueio'
  | 'ia_pausa'
  | 'upload_bloqueado'
  | 'idor'
  | 'totp_falha'
  | 'outro'

export type SegurancaSeveridade = 'info' | 'aviso' | 'alto' | 'critico'

export async function registrarSegurancaEvento(opts: {
  tipo: SegurancaEventoTipo
  severidade?: SegurancaSeveridade
  ip?: string | null
  userId?: string | null
  officeId?: string | null
  rota?: string | null
  detalhe?: Record<string, unknown>
}): Promise<void> {
  const admin = tryCreateAdminClient()
  if (!admin) return
  try {
    await admin.from('seguranca_eventos').insert({
      tipo: opts.tipo,
      severidade: opts.severidade || 'info',
      ip: opts.ip ? String(opts.ip).slice(0, 64) : null,
      user_id: opts.userId || null,
      office_id: opts.officeId || null,
      rota: opts.rota ? String(opts.rota).slice(0, 300) : null,
      detalhe: (opts.detalhe || {}) as Json,
    })
  } catch (e) {
    console.warn(
      '[seguranca] falha ao registrar evento',
      e instanceof Error ? e.message : e,
    )
  }
}
