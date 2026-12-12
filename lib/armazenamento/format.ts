import type { NivelAvisoEspaco } from '@/lib/armazenamento/tipos'

/** Formata bytes para exibição (ex.: 1,6 GB). */
export function formatarBytes(bytes: number): string {
  const n = Math.max(0, Number(bytes) || 0)
  if (n < 1024) return `${Math.round(n)} B`
  if (n < 1024 * 1024) {
    return `${(n / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} KB`
  }
  if (n < 1024 * 1024 * 1024) {
    return `${(n / (1024 * 1024)).toLocaleString('pt-BR', {
      maximumFractionDigits: 1,
    })} MB`
  }
  return `${(n / (1024 * 1024 * 1024)).toLocaleString('pt-BR', {
    maximumFractionDigits: 1,
  })} GB`
}

export function pctUso(usado: number, limite: number): number {
  if (limite <= 0) return 100
  return Math.min(100, Math.round((usado / limite) * 1000) / 10)
}

export function nivelAvisoEspaco(usado: number, limite: number): NivelAvisoEspaco {
  const pct = pctUso(usado, limite)
  if (pct >= 100) return 'cheio'
  if (pct >= 95) return 'aviso95'
  if (pct >= 80) return 'aviso80'
  return 'ok'
}

export function rotuloTipoArquivo(
  tipo: string,
): 'PDF' | 'Imagens' | 'Documentos gerados' | 'Outros' {
  if (tipo === 'pdf') return 'PDF'
  if (tipo === 'imagem') return 'Imagens'
  if (tipo === 'documento_gerado') return 'Documentos gerados'
  return 'Outros'
}
