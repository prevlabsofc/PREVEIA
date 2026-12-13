import type { CategoriaDocSensivel } from '@/lib/lgpd/constantes'

export type AcaoAcessoDoc = 'visualizacao' | 'download'

export function reportarAcessoDocumentoSensivel(opts: {
  clientId?: string | null
  officeId?: string | null
  documentId?: string | null
  storagePath?: string | null
  titulo?: string | null
  agentType?: string | null
  nomeArquivo?: string | null
  categoria?: CategoriaDocSensivel | null
  acao?: AcaoAcessoDoc
}): void {
  if (typeof window === 'undefined') return
  void fetch('/api/lgpd/acessos', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      clientId: opts.clientId ?? null,
      officeId: opts.officeId ?? null,
      documentId: opts.documentId ?? null,
      storagePath: opts.storagePath ?? null,
      titulo: opts.titulo ?? null,
      agentType: opts.agentType ?? null,
      nomeArquivo: opts.nomeArquivo ?? null,
      categoria: opts.categoria ?? null,
      acao: opts.acao ?? 'visualizacao',
    }),
  }).catch(() => {})
}
