import type { SupabaseClient } from '@supabase/supabase-js'
import {
  ASSINATURA_INPUT_MAX_BYTES,
  isImageFile,
  isPdfFile,
  processarAssinaturaImagem,
} from '@/lib/media/image-process'
import { pdfPrimeiraPaginaParaPng } from '@/lib/media/pdf-page-to-png'
import {
  ASSINATURA_MAX_BYTES,
  SIGNATURES_BUCKET,
  assinaturaDeBytesPng,
  caminhoAssinaturaStorage,
} from '@/lib/assinatura-escritorio'

export async function processarArquivoAssinatura(
  file: File,
): Promise<{ file: File; dataUrl: string } | { error: string }> {
  if (file.size > ASSINATURA_INPUT_MAX_BYTES) {
    return { error: 'Arquivo muito grande (máximo 5 MB).' }
  }
  try {
    let imagem = file
    if (isPdfFile(file)) {
      imagem = await pdfPrimeiraPaginaParaPng(file)
    } else if (!isImageFile(file)) {
      return { error: 'Use PNG, JPG ou PDF.' }
    }
    const result = await processarAssinaturaImagem(imagem)
    if (result.file.size > ASSINATURA_MAX_BYTES) {
      // Reprocessa em resolução menor
      const menor = await processarAssinaturaImagem(
        new File([result.file], 'assinatura.png', { type: 'image/png' }),
      )
      if (menor.file.size > ASSINATURA_MAX_BYTES) {
        return { error: 'Assinatura ficou grande demais após o processamento.' }
      }
      return menor
    }
    return result
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Não foi possível processar a assinatura.' }
  }
}

export async function salvarAssinaturaAdvogado(
  supabase: SupabaseClient,
  lawyerId: string,
  file: File,
): Promise<{ path: string; dataUrl: string } | { error: string }> {
  const processado = await processarArquivoAssinatura(file)
  if ('error' in processado) return processado

  const valid = assinaturaDeBytesPng(new Uint8Array(await processado.file.arrayBuffer()))
  if (!valid) return { error: 'PNG de assinatura inválido após o processamento.' }

  const path = `${lawyerId}/assinatura.png`
  const { error } = await supabase.storage.from(SIGNATURES_BUCKET).upload(path, processado.file, {
    upsert: true,
    contentType: 'image/png',
    cacheControl: '3600',
  })
  if (error) return { error: error.message }

  const { error: dbErr } = await supabase
    .from('lawyers')
    .update({ signature_url: path })
    .eq('id', lawyerId)
  if (dbErr) return { error: dbErr.message }

  return { path, dataUrl: processado.dataUrl }
}

export async function removerAssinaturaAdvogado(
  supabase: SupabaseClient,
  lawyerId: string,
  signatureUrl?: string | null,
): Promise<{ error?: string }> {
  const path = caminhoAssinaturaStorage(signatureUrl) || `${lawyerId}/assinatura.png`
  await supabase.storage.from(SIGNATURES_BUCKET).remove([path])
  const { error } = await supabase
    .from('lawyers')
    .update({ signature_url: null })
    .eq('id', lawyerId)
  if (error) return { error: error.message }
  return {}
}
