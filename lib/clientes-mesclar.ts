import type { SupabaseClient } from '@supabase/supabase-js'

import { cpfDigitos, mesmoCpf, type ClienteCpfResumo } from '@/lib/clientes-cpf'

export type ResultadoMescla = {
  principal_id: string
  removidos: string[]
  reatribuicoes: Record<string, number>
}

type TabelaFk = {
  tabela: string
  coluna: string
}

/** FKs conhecidas que apontam para clients — reatribuídas no merge. */
export const TABELAS_FK_CLIENTE: TabelaFk[] = [
  { tabela: 'documents', coluna: 'client_id' },
  { tabela: 'client_notes', coluna: 'client_id' },
  { tabela: 'contract_fees', coluna: 'client_id' },
  { tabela: 'aprovacoes_cliente', coluna: 'client_id' },
  { tabela: 'ia_conversations', coluna: 'client_id' },
  { tabela: 'newsletter_subscribers', coluna: 'client_id' },
  { tabela: 'tasks', coluna: 'cliente_id' },
  { tabela: 'processos', coluna: 'cliente_id' },
  { tabela: 'jurisprudencia_uso', coluna: 'client_id' },
]

async function reatribuirFk(
  db: SupabaseClient,
  tabela: string,
  coluna: string,
  de: string,
  para: string
): Promise<number> {
  const { data, error } = await db
    .from(tabela)
    .update({ [coluna]: para })
    .eq(coluna, de)
    .select('id')

  if (error) {
    // Tabela/coluna inexistente na base — ignora sem abortar o merge.
    if (error.code === '42P01' || error.code === '42703' || /does not exist|schema cache/i.test(error.message)) {
      return 0
    }
    throw new Error(`${tabela}.${coluna}: ${error.message}`)
  }
  return (data ?? []).length
}

/**
 * Mescla duplicados no cliente (via RLS do usuário).
 * Preferir a RPC `mesclar_clientes_duplicados` quando disponível.
 */
export async function mesclarClientesLocal(
  db: SupabaseClient,
  principalId: string,
  duplicadoIds: string[]
): Promise<ResultadoMescla> {
  const ids = [...new Set(duplicadoIds.filter((id) => id && id !== principalId))]
  if (!ids.length) throw new Error('nenhum_duplicado')

  const { data: principal, error: errP } = await db
    .from('clients')
    .select('id, name, cpf, office_id, lawyer_id, phone, email, address, notes, status')
    .eq('id', principalId)
    .maybeSingle()

  if (errP || !principal) throw new Error('principal_nao_encontrado')

  const { data: dups, error: errD } = await db
    .from('clients')
    .select('id, name, cpf, office_id, lawyer_id, phone, email, address, notes, status, created_at')
    .in('id', ids)

  if (errD) throw new Error(errD.message)
  const lista = (dups ?? []) as ClienteCpfResumo[]
  if (lista.length !== ids.length) throw new Error('duplicado_nao_encontrado')

  for (const d of lista) {
    if (!mesmoCpf(principal.cpf, d.cpf)) throw new Error('cpf_diferente')
    const officeP = principal.office_id ?? null
    const officeD = d.office_id ?? null
    if (officeP && officeD && officeP !== officeD) throw new Error('escritorio_diferente')
  }

  const reatribuicoes: Record<string, number> = {}
  for (const dupId of ids) {
    for (const { tabela, coluna } of TABELAS_FK_CLIENTE) {
      const n = await reatribuirFk(db, tabela, coluna, dupId, principalId)
      if (n > 0) reatribuicoes[`${tabela}.${coluna}`] = (reatribuicoes[`${tabela}.${coluna}`] || 0) + n
    }
  }

  // Preenche campos vazios do principal com dados do duplicado (sem sobrescrever).
  const patch: Record<string, unknown> = {}
  for (const d of lista) {
    const row = d as Record<string, unknown>
    for (const campo of ['phone', 'email', 'address', 'notes', 'name'] as const) {
      const atual = String((principal as Record<string, unknown>)[campo] ?? '').trim()
      const candidato = String(row[campo] ?? '').trim()
      if (!atual && candidato && patch[campo] == null) patch[campo] = candidato
    }
  }
  if (Object.keys(patch).length) {
    await db.from('clients').update(patch).eq('id', principalId)
  }

  // Arquiva/remove duplicados: arquivar primeiro; se falhar delete (cascade FKs já reatribuídas).
  for (const dupId of ids) {
    const { error: upErr } = await db
      .from('clients')
      .update({ status: 'archived', arquivado: true })
      .eq('id', dupId)
    if (upErr && !/arquivado/i.test(upErr.message)) {
      // continua para delete
    }
    const { error: delErr } = await db.from('clients').delete().eq('id', dupId)
    if (delErr) throw new Error(`falha_ao_remover_duplicado: ${delErr.message}`)
  }

  return { principal_id: principalId, removidos: ids, reatribuicoes }
}

export async function buscarClientePorCpfNoEscritorio(
  db: SupabaseClient,
  opts: { cpf: string; officeId: string | null; lawyerId: string; excluirId?: string | null }
): Promise<ClienteCpfResumo | null> {
  const digits = cpfDigitos(opts.cpf)
  if (!digits) return null

  let q = db
    .from('clients')
    .select('id, name, cpf, office_id, lawyer_id, created_at, status')
    .limit(5000)

  if (opts.officeId) {
    q = q.eq('office_id', opts.officeId)
  } else {
    q = q.eq('lawyer_id', opts.lawyerId)
  }

  const { data, error } = await q
  if (error) throw new Error(error.message)

  const hit = ((data ?? []) as ClienteCpfResumo[]).find((c) => {
    if (opts.excluirId && c.id === opts.excluirId) return false
    return mesmoCpf(c.cpf, digits)
  })
  return hit ?? null
}
