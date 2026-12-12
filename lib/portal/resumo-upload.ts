/**
 * Após upload do cliente: extrai texto (quando possível), gera resumo IA
 * e persiste em ia_anexos_resumo. Soft-fail — nunca bloqueia o upload.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { extrairConteudoArquivo } from '@/lib/anexos/extrair-conteudo'
import {
  resumirAnexoTexto,
  salvarResumoAnexo,
} from '@/lib/ia/resumo-anexo'

export async function gerarResumoUploadPortal(opts: {
  admin: SupabaseClient
  file: File
  storagePath: string
  nomeArquivo: string
  mime: string
  userId: string
  officeId: string | null
}): Promise<void> {
  try {
    const extraido = await extrairConteudoArquivo(opts.file)
    const texto = String(extraido.texto || '').trim()
    if (!texto || texto.length < 40) {
      const resumoCurto = `Documento enviado pelo cliente via portal: ${opts.nomeArquivo}`
      await salvarResumoAnexo({
        supabase: opts.admin,
        userId: opts.userId,
        officeId: opts.officeId,
        storagePath: opts.storagePath,
        nomeArquivo: opts.nomeArquivo,
        mime: opts.mime,
        estruturado: {
          tipo_documento: 'outro',
          resumo: resumoCurto,
        },
        resumoTexto: resumoCurto,
      })
      return
    }

    const { estruturado, resumoTexto } = await resumirAnexoTexto({
      texto,
      nomeArquivo: opts.nomeArquivo,
      userId: opts.userId,
      officeId: opts.officeId,
    })

    await salvarResumoAnexo({
      supabase: opts.admin,
      userId: opts.userId,
      officeId: opts.officeId,
      storagePath: opts.storagePath,
      nomeArquivo: opts.nomeArquivo,
      mime: opts.mime,
      estruturado,
      resumoTexto,
    })
  } catch (e) {
    console.warn(
      '[portal] resumo de upload falhou:',
      e instanceof Error ? e.message : e,
    )
  }
}
