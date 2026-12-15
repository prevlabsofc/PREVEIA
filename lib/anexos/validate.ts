import {
  ANEXO_MAX_ARQUIVOS,
  ANEXO_MAX_BYTES,
  ANEXO_MAX_TOTAL_BYTES,
  ehTipoAceito,
  formatarTamanho,
  kindDeArquivo,
  type AnexoKind,
} from '@/lib/anexos/types'

export type ValidacaoArquivo =
  | { ok: true; kind: AnexoKind }
  | { ok: false; erro: string }

export function validarArquivo(file: File): ValidacaoArquivo {
  if (!ehTipoAceito(file)) {
    return {
      ok: false,
      erro: `Tipo não suportado: ${file.name}. Use imagem, PDF, DOC/DOCX, XLS/XLSX, CSV ou TXT.`,
    }
  }
  if (file.size > ANEXO_MAX_BYTES) {
    return {
      ok: false,
      erro: `${file.name} excede ${formatarTamanho(ANEXO_MAX_BYTES)} (tem ${formatarTamanho(file.size)}).`,
    }
  }
  if (file.size <= 0) {
    return { ok: false, erro: `${file.name} está vazio.` }
  }
  return { ok: true, kind: kindDeArquivo(file) }
}

export function filtrarArquivosValidos(
  files: File[],
  jaTem = 0,
  bytesJaTem = 0,
): { aceitos: File[]; erros: string[] } {
  const erros: string[] = []
  const aceitos: File[] = []
  const resto = Math.max(0, ANEXO_MAX_ARQUIVOS - jaTem)

  if (files.length + jaTem > ANEXO_MAX_ARQUIVOS) {
    erros.push(`Máximo de ${ANEXO_MAX_ARQUIVOS} arquivos por mensagem.`)
  }

  let totalBytes = bytesJaTem
  for (const file of files.slice(0, resto)) {
    const v = validarArquivo(file)
    if (!v.ok) {
      erros.push(v.erro)
      continue
    }
    if (totalBytes + file.size > ANEXO_MAX_TOTAL_BYTES) {
      erros.push(
        `${file.name} estoura o total de ${formatarTamanho(ANEXO_MAX_TOTAL_BYTES)} por mensagem.`,
      )
      continue
    }
    totalBytes += file.size
    aceitos.push(file)
  }

  return { aceitos, erros }
}
