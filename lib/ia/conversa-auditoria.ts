/**
 * Auditoria de compartilhamento/acesso a conversas IA.
 * Nunca grava conteúdo da conversa nem dados de clientes.
 */

type AuditInsertClient = {
  from: (table: string) => {
    insert: (row: Record<string, unknown>) => PromiseLike<{ error: { message: string } | null }>
  }
}

export type AcaoAuditoriaConversaIa =
  | 'IA_CONVERSA_COMPARTILHAR'
  | 'IA_CONVERSA_ALTERAR_PAPEL'
  | 'IA_CONVERSA_REVOGAR'
  | 'IA_CONVERSA_PEDIR_ACESSO'
  | 'IA_CONVERSA_APROVAR_ACESSO'
  | 'IA_CONVERSA_RECUSAR_ACESSO'
  | 'IA_CONVERSA_ACESSAR'

export async function logAuditoriaConversaIa(
  supabase: AuditInsertClient,
  opts: {
    lawyerId: string
    lawyerName?: string | null
    action: AcaoAuditoriaConversaIa
    conversaId: string
    alvoUsuarioId?: string | null
    papel?: string | null
    officeId?: string | null
  },
): Promise<void> {
  try {
    await supabase.from('audit_logs').insert({
      lawyer_id: opts.lawyerId,
      lawyer_name: opts.lawyerName || '',
      action: opts.action,
      resource: 'ia_conversation',
      details: {
        conversa_id: opts.conversaId,
        alvo_usuario_id: opts.alvoUsuarioId ?? null,
        papel: opts.papel ?? null,
        office_id: opts.officeId ?? null,
      },
    })
  } catch {
    /* auditoria não deve quebrar o fluxo */
  }
}
