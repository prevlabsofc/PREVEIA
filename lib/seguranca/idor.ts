/**
 * Helpers IDOR — confirma que recurso pertence ao office/usuário (SEC-2).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { registrarSegurancaEvento } from '@/lib/seguranca/eventos'

export async function assertClienteDoEscopo(opts: {
  db: SupabaseClient
  clientId: string
  userId: string
  officeId?: string | null
  rota?: string
}): Promise<{ ok: true } | { ok: false; response: Response }> {
  let q = opts.db
    .from('clients')
    .select('id, lawyer_id, office_id')
    .eq('id', opts.clientId)

  if (opts.officeId) {
    q = q.eq('office_id', opts.officeId)
  } else {
    q = q.eq('lawyer_id', opts.userId)
  }

  const { data } = await q.maybeSingle()
  if (!data) {
    void registrarSegurancaEvento({
      tipo: 'idor',
      severidade: 'alto',
      userId: opts.userId,
      officeId: opts.officeId,
      rota: opts.rota,
      detalhe: { recurso: 'client', id: opts.clientId },
    })
    return {
      ok: false,
      response: Response.json({ error: 'nao_encontrado' }, { status: 404 }),
    }
  }
  return { ok: true }
}

export async function assertDocumentoDoEscopo(opts: {
  db: SupabaseClient
  documentId: string
  userId: string
  officeId?: string | null
  rota?: string
}): Promise<{ ok: true } | { ok: false; response: Response }> {
  let q = opts.db
    .from('documents')
    .select('id, lawyer_id, office_id')
    .eq('id', opts.documentId)

  if (opts.officeId) {
    q = q.eq('office_id', opts.officeId)
  } else {
    q = q.eq('lawyer_id', opts.userId)
  }

  const { data } = await q.maybeSingle()
  if (!data) {
    void registrarSegurancaEvento({
      tipo: 'idor',
      severidade: 'alto',
      userId: opts.userId,
      officeId: opts.officeId,
      rota: opts.rota,
      detalhe: { recurso: 'document', id: opts.documentId },
    })
    return {
      ok: false,
      response: Response.json({ error: 'nao_encontrado' }, { status: 404 }),
    }
  }
  return { ok: true }
}
