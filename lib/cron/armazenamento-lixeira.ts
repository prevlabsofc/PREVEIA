/**
 * Apaga definitivo arquivos na lixeira há mais de 30 dias.
 * Idempotente: RPC só retorna expirados; delete é no-op se já sumiu.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { asRows } from '@/lib/supabase/as-db-patch'

type AdminClient = SupabaseClient<Database>

type Expirado = {
  id: string
  bucket: string
  path: string
  size_bytes: number
}

export type ResultadoLixeira = {
  candidatos: number
  apagados: number
  falhas?: string[]
  migrationPendente?: boolean
  aviso?: string
}

export async function processarArmazenamentoLixeira(
  admin: AdminClient,
  opts?: { limite?: number },
): Promise<ResultadoLixeira> {
  const limite = Math.min(500, Math.max(1, opts?.limite ?? 200))

  const { data, error } = await admin.rpc('armazenamento_lixeira_expirada', {
    p_limite: limite,
  })

  if (error) {
    return {
      candidatos: 0,
      apagados: 0,
      migrationPendente: true,
      aviso: error.message,
    }
  }

  const itens = asRows<Expirado[]>(data || [])
  let apagados = 0
  const falhas: string[] = []

  for (const item of itens) {
    try {
      if (item.bucket && item.path) {
        await admin.storage.from(item.bucket).remove([item.path])
      }
      const { error: delErr } = await admin
        .from('armazenamento_arquivos')
        .delete()
        .eq('id', item.id)
      if (delErr) {
        falhas.push(`${item.id}: ${delErr.message}`)
      } else {
        apagados += 1
      }
    } catch (e) {
      falhas.push(`${item.id}: ${e instanceof Error ? e.message : 'erro'}`)
    }
  }

  return {
    candidatos: itens.length,
    apagados,
    falhas: falhas.length ? falhas : undefined,
  }
}
