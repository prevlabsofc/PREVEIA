import { limitesAnexoPorTipo, type LimitesPlano } from '@/lib/planos/limites'
import { formatarBytes } from '@/lib/armazenamento/format'
import type { TipoArquivoArmazenamento } from '@/lib/armazenamento/tipos'

export function tipoArquivoDeMimeNome(opts: {
  name: string
  mime?: string
}): TipoArquivoArmazenamento {
  const ext = (opts.name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] || '')
  const mime = (opts.mime || '').toLowerCase()
  if (
    mime.startsWith('image/') ||
    ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif'].includes(ext)
  ) {
    return 'imagem'
  }
  if (mime.includes('pdf') || ext === 'pdf') return 'pdf'
  if (
    ['docx', 'doc'].includes(ext) ||
    mime.includes('word') ||
    mime.includes('officedocument')
  ) {
    return 'documento_gerado'
  }
  return 'outro'
}

export type ValidacaoAnexoPlano =
  | { ok: true; tipo: TipoArquivoArmazenamento; maxBytes: number }
  | { ok: false; erro: string; codigo: 'tipo' | 'tamanho' | 'vazio' }

/**
 * Valida tamanho por tipo segundo o plano (servidor = fonte da verdade).
 */
export function validarAnexoContraPlano(
  file: { name: string; size: number; type?: string },
  plan: string | null | undefined,
): ValidacaoAnexoPlano {
  if (file.size <= 0) {
    return { ok: false, erro: `${file.name} está vazio.`, codigo: 'vazio' }
  }
  const tipo = tipoArquivoDeMimeNome({ name: file.name, mime: file.type })
  const lim = limitesAnexoPorTipo(plan)
  const maxBytes =
    tipo === 'pdf'
      ? lim.pdfMaxBytes
      : tipo === 'imagem'
        ? lim.imagemMaxBytes
        : lim.anexoMaxBytes

  if (file.size > maxBytes) {
    return {
      ok: false,
      erro: `${file.name} excede ${formatarBytes(maxBytes)} (tem ${formatarBytes(file.size)}).`,
      codigo: 'tamanho',
    }
  }
  return { ok: true, tipo, maxBytes }
}

export function maxBytesDoTipo(
  tipo: TipoArquivoArmazenamento,
  limites: Pick<
    LimitesPlano,
    'pdfMaxBytes' | 'imagemMaxBytes' | 'anexoMaxBytes'
  >,
): number {
  if (tipo === 'pdf') return limites.pdfMaxBytes
  if (tipo === 'imagem') return limites.imagemMaxBytes
  return limites.anexoMaxBytes
}
