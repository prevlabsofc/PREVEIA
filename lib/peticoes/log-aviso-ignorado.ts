/**
 * Registra em audit_logs quando o usuário clica "Gerar mesmo assim".
 * Não cria tabela — usa audit_logs existente.
 */

import type { ProblemaRegra } from '@/lib/peticoes/regras-elegibilidade'

type AuditInsertClient = {
  from: (table: string) => {
    insert: (row: Record<string, unknown>) => PromiseLike<{ error: { message: string } | null }>
  }
}

export async function logAvisoPeticaoIgnorado(
  supabase: AuditInsertClient,
  opts: {
    lawyerId: string
    lawyerName?: string | null
    agentType: string
    avisos: ProblemaRegra[]
  },
): Promise<void> {
  if (!opts.avisos.length) return
  try {
    await supabase.from('audit_logs').insert({
      lawyer_id: opts.lawyerId,
      lawyer_name: opts.lawyerName || '',
      action: 'PETICAO_AVISO_IGNORADO',
      resource: 'peticao_regras',
      details: {
        agent_type: opts.agentType,
        regra_ids: opts.avisos.map((a) => a.id),
        mensagens: opts.avisos.map((a) => a.mensagem),
        fontes: opts.avisos.map((a) => a.fonte),
      },
    })
  } catch {
    /* não quebra geração */
  }
}
