import type { SupabaseClient } from '@supabase/supabase-js'
import { CHECKLIST_INSS } from '@/lib/checklist-inss'
import {
  PORTAL_CHECKLIST_PADRAO,
  PORTAL_ETAPAS_PADRAO,
} from '@/lib/portal/shared'

function resolverItensChecklist(tipoBeneficio?: string | null): string[] {
  const tipo = String(tipoBeneficio || '').trim()
  if (tipo && CHECKLIST_INSS[tipo]) {
    return [...CHECKLIST_INSS[tipo]]
  }
  // Tenta match parcial por chave
  if (tipo) {
    const chave = Object.keys(CHECKLIST_INSS).find((k) =>
      k.toLowerCase().includes(tipo.toLowerCase()) ||
      tipo.toLowerCase().includes(k.toLowerCase().slice(0, 12)),
    )
    if (chave) return [...CHECKLIST_INSS[chave]]
  }
  return [...PORTAL_CHECKLIST_PADRAO]
}

/** Cria checklist padrão se o cliente ainda não tiver itens. */
export async function garantirChecklistPadrao(
  admin: SupabaseClient,
  opts: {
    clientId: string
    officeId: string | null
    createdBy: string
    tipoBeneficio?: string | null
  },
): Promise<void> {
  const { count } = await admin
    .from('portal_checklist_itens')
    .select('id', { count: 'exact', head: true })
    .eq('client_id', opts.clientId)

  if ((count ?? 0) > 0) return

  const itens = resolverItensChecklist(opts.tipoBeneficio)
  const rows = itens.map((titulo, i) => ({
    client_id: opts.clientId,
    office_id: opts.officeId,
    titulo,
    ordem: i + 1,
    obrigatorio: true,
    status: 'pendente' as const,
    created_by: opts.createdBy,
  }))

  if (rows.length) {
    await admin.from('portal_checklist_itens').insert(rows)
  }
}

/** Cria etapas padrão se o cliente ainda não tiver. */
export async function garantirEtapasPadrao(
  admin: SupabaseClient,
  opts: {
    clientId: string
    officeId: string | null
    updatedBy: string
  },
): Promise<void> {
  const { count } = await admin
    .from('portal_etapas')
    .select('id', { count: 'exact', head: true })
    .eq('client_id', opts.clientId)

  if ((count ?? 0) > 0) return

  const rows = PORTAL_ETAPAS_PADRAO.map((e, idx) => ({
    client_id: opts.clientId,
    office_id: opts.officeId,
    chave: e.chave,
    titulo: e.titulo,
    ordem: e.ordem,
    status: idx === 0 ? ('atual' as const) : ('pendente' as const),
    updated_by: opts.updatedBy,
  }))

  await admin.from('portal_etapas').insert(rows)
}
