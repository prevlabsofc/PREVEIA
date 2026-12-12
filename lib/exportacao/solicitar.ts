/**
 * Cria solicitação de Exportar tudo e dispara processamento em background.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { asRows } from '@/lib/supabase/as-db-patch'
import { resolverEscopoExportacao } from '@/lib/exportacao/escopo'
import type { ExportacaoSolicitacao } from '@/lib/exportacao/tipos'
import { BUCKET_EXPORTACOES } from '@/lib/exportacao/constantes'

const COOLDOWN_MS = 15 * 60 * 1000 // 15 min entre pedidos do mesmo usuário

export async function criarSolicitacaoExportacao(
  supabase: SupabaseClient<Database>,
  userId: string,
  officeIdOverride?: string | null,
): Promise<{
  ok: boolean
  solicitacao?: ExportacaoSolicitacao
  error?: string
  migrationPendente?: boolean
}> {
  const escopo = await resolverEscopoExportacao(
    supabase,
    userId,
    officeIdOverride,
  )
  if (!escopo) {
    return { ok: false, error: 'Escritório não encontrado' }
  }

  const desde = new Date(Date.now() - COOLDOWN_MS).toISOString()
  const { data: recentes, error: recentErr } = await supabase
    .from('exportacao_solicitacoes')
    .select('id, status, created_at')
    .eq('lawyer_id', userId)
    .gte('created_at', desde)
    .in('status', ['pendente', 'processando', 'pronto'])
    .limit(1)

  if (recentErr) {
    if (/does not exist|schema cache|Could not find/i.test(recentErr.message)) {
      return {
        ok: false,
        error: 'Migration de exportação ainda não aplicada',
        migrationPendente: true,
      }
    }
    return { ok: false, error: recentErr.message }
  }

  if (recentes && recentes.length > 0) {
    const st = recentes[0].status
    if (st === 'pendente' || st === 'processando') {
      return {
        ok: false,
        error: 'Já existe uma exportação em andamento. Aguarde a conclusão.',
      }
    }
    return {
      ok: false,
      error: 'Aguarde alguns minutos antes de solicitar outra exportação.',
    }
  }

  const { data, error } = await supabase
    .from('exportacao_solicitacoes')
    .insert({
      office_id: escopo.officeId,
      lawyer_id: escopo.lawyerId,
      escopo: escopo.escopo,
      status: 'pendente',
      storage_bucket: BUCKET_EXPORTACOES,
      itens_resumo: {},
    })
    .select('*')
    .single()

  if (error) {
    if (/does not exist|schema cache|Could not find/i.test(error.message)) {
      return {
        ok: false,
        error: 'Migration de exportação ainda não aplicada',
        migrationPendente: true,
      }
    }
    return { ok: false, error: error.message }
  }

  const solicitacao = asRows<ExportacaoSolicitacao>(data)
  // Processamento em background fica a cargo da rota API (`after` + service role).
  return { ok: true, solicitacao }
}

export async function listarSolicitacoesExportacao(
  supabase: SupabaseClient<Database>,
  userId: string,
  limit = 10,
): Promise<{
  itens: ExportacaoSolicitacao[]
  migrationPendente?: boolean
  error?: string
}> {
  const { data, error } = await supabase
    .from('exportacao_solicitacoes')
    .select('*')
    .eq('lawyer_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error) {
    if (/does not exist|schema cache|Could not find/i.test(error.message)) {
      return { itens: [], migrationPendente: true }
    }
    return { itens: [], error: error.message }
  }
  return { itens: asRows<ExportacaoSolicitacao[]>(data || []) }
}
