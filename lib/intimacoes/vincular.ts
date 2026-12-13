/**
 * Vincula intimação DJEN a processo/cliente do escritório pelo número CNJ.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { normalizarNumeroProcesso } from '@/lib/datajud'
import type { VinculoResultado } from './tipos'

type ProcessoRow = {
  id: string
  numero: string
  cliente: string | null
  cliente_id: string | null
  lawyer_id: string
  office_id?: string | null
}

export async function vincularPorNumeroProcesso(
  db: SupabaseClient,
  opts: {
    numeroProcesso: string
    officeId: string | null
    lawyerId: string
    ownerId?: string | null
    memberIds?: string[]
  },
): Promise<VinculoResultado> {
  const digits = normalizarNumeroProcesso(opts.numeroProcesso)
  if (digits.length !== 20) {
    return {
      vinculo: 'sem_vinculo',
      processoId: null,
      clientId: null,
      clienteNome: '',
      responsavelId: opts.ownerId || opts.lawyerId,
    }
  }

  let q = db.from('processos').select('id, numero, cliente, cliente_id, lawyer_id, office_id')
  if (opts.officeId) {
    const { montarOr, escapePostgrestOrEq } = await import(
      '@/lib/seguranca/postgrest-escape'
    )
    q = q.or(
      montarOr(
        escapePostgrestOrEq('office_id', opts.officeId),
        escapePostgrestOrEq('lawyer_id', opts.lawyerId),
      ),
    )
  } else if (opts.memberIds && opts.memberIds.length > 0) {
    q = q.in('lawyer_id', opts.memberIds)
  } else {
    q = q.eq('lawyer_id', opts.lawyerId)
  }

  const { data, error } = await q.limit(200)
  if (error) {
    console.warn('[intimacoes/vincular]', error.message)
    return {
      vinculo: 'sem_vinculo',
      processoId: null,
      clientId: null,
      clienteNome: '',
      responsavelId: opts.ownerId || opts.lawyerId,
    }
  }

  const match = ((data || []) as ProcessoRow[]).find(
    (p) => normalizarNumeroProcesso(p.numero) === digits,
  )

  if (!match) {
    return {
      vinculo: 'sem_vinculo',
      processoId: null,
      clientId: null,
      clienteNome: '',
      responsavelId: opts.ownerId || opts.lawyerId,
    }
  }

  return {
    vinculo: 'vinculado',
    processoId: match.id,
    clientId: match.cliente_id,
    clienteNome: String(match.cliente || '').trim(),
    responsavelId: match.lawyer_id || opts.ownerId || opts.lawyerId,
  }
}
