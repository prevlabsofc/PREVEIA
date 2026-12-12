'use client'

import { Download, FileDown } from 'lucide-react'

type Props = {
  html: string
  titulo: string
}

/**
 * Botões de download — stubs.
 *
 * TODO-INTEGRACAO (Prompt E / DownloadButtons):
 * - Conectar bloqueio de download por plano/cota.
 * - Reutilizar components/DownloadButtons.tsx e rotas de geração DOCX/PDF.
 * - lib/editor/docx-io.htmlParaDocxBlob já gera Blob localmente se precisar
 *   de fallback de desenvolvimento (não substitui o fluxo oficial).
 */
export function DownloadAcoes({ html, titulo }: Props) {
  function stub(formato: 'docx' | 'pdf') {
    // TODO-INTEGRACAO Prompt E: chamar DownloadButtons / API de download
    // com bloqueio de plano. Não implementar download real aqui.
    void html
    void titulo
    window.alert(
      `Download ${formato.toUpperCase()} ainda não integrado.\n` +
        'Conectar em DownloadButtons (Prompt E).',
    )
  }

  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={() => stub('docx')}
        className="inline-flex items-center gap-1.5 rounded-md border border-black/10 bg-white/70 px-3 py-2 text-sm dark:border-white/15 dark:bg-white/5"
      >
        <FileDown className="h-4 w-4" />
        DOCX (stub)
      </button>
      <button
        type="button"
        onClick={() => stub('pdf')}
        className="inline-flex items-center gap-1.5 rounded-md border border-black/10 bg-white/70 px-3 py-2 text-sm dark:border-white/15 dark:bg-white/5"
      >
        <Download className="h-4 w-4" />
        PDF (stub)
      </button>
    </div>
  )
}
