import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { categorizarDocumentoSensivel } from '@/lib/lgpd/categorias'
import type { CategoriaDocSensivel } from '@/lib/lgpd/constantes'

type AcessoInsert =
  Database['public']['Tables']['lgpd_acesso_documentos_log']['Insert']

export type RegistrarAcessoOpts = {
  lawyerId: string
  officeId?: string | null
  clientId?: string | null
  documentId?: string | null
  storagePath?: string | null
  titulo?: string | null
  agentType?: string | null
  nomeArquivo?: string | null
  /** Força categoria; se omitido, classifica pelo título/tipo. */
  categoria?: CategoriaDocSensivel | null
}

/**
 * Registra abertura de documento sensível. Soft-fail se migration ausente
 * ou se o documento não for classificado como sensível.
 */
export async function registrarAcessoDocumentoSensivel(
  db: SupabaseClient,
  opts: RegistrarAcessoOpts,
): Promise<{ ok: boolean; registrado: boolean }> {
  const categoria =
    opts.categoria ??
    categorizarDocumentoSensivel({
      titulo: opts.titulo,
      agentType: opts.agentType,
      nomeArquivo: opts.nomeArquivo,
    })

  if (!categoria) {
    return { ok: true, registrado: false }
  }

  const payload: AcessoInsert = {
    lawyer_id: opts.lawyerId,
    office_id: opts.officeId ?? null,
    client_id: opts.clientId ?? null,
    document_id: opts.documentId ?? null,
    storage_path: opts.storagePath ?? null,
    titulo: opts.titulo ?? opts.nomeArquivo ?? null,
    categoria,
  }

  const { error } = await db.from('lgpd_acesso_documentos_log').insert(payload)

  if (error) {
    // Migration ainda não aplicada — não bloqueia o fluxo.
    if (
      /does not exist|schema cache|Could not find|relation/i.test(error.message)
    ) {
      return { ok: true, registrado: false }
    }
    console.error('[lgpd/acesso]', error.message)
    return { ok: false, registrado: false }
  }

  return { ok: true, registrado: true }
}
