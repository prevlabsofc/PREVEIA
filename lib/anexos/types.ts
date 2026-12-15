/** Tipos e constantes compartilhadas de anexos (IA, Chat, Petição, Ficha). */

export const ANEXO_MAX_BYTES = 20 * 1024 * 1024 // 20 MB (teto client; servidor usa plano)
export const ANEXO_MAX_ARQUIVOS = 10
/** Soma dos anexos de uma mensagem (client). */
export const ANEXO_MAX_TOTAL_BYTES = 100 * 1024 * 1024 // 100 MB
/** Uploads simultâneos no composer. */
export const ANEXO_UPLOAD_PARALELO = 3
/** @deprecated use COMPRESSAO_IMG.maxPx em lib/armazenamento */
export const ANEXO_IMG_MAX_PX = 2000
export const BUCKET_ANEXOS = 'conversation-attachments'

export type AnexoContexto = 'ia' | 'chat' | 'peticao' | 'cliente'

export type AnexoKind = 'image' | 'pdf' | 'docx' | 'doc' | 'xlsx' | 'xls' | 'csv' | 'txt' | 'other'

export type AnexoMeta = {
  id: string
  name: string
  mime: string
  size: number
  path: string
  kind: AnexoKind
  /** URL assinada temporária (opcional). */
  url?: string | null
  /** Miniatura data-URL para imagens (só UI local). */
  previewUrl?: string | null
}

export type PendingAttachment = {
  localId: string
  file: File
  name: string
  mime: string
  size: number
  kind: AnexoKind
  previewUrl: string | null
  progress: number
  status: 'pending' | 'uploading' | 'done' | 'error'
  error?: string
  uploaded?: AnexoMeta | null
}

export const ACCEPT_EXT = [
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.heic',
  '.heif',
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.csv',
  '.txt',
] as const

export const ACCEPT_ATTR = ACCEPT_EXT.join(',')

const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv',
  txt: 'text/plain',
}

export function extDeNome(name: string): string {
  const m = name.toLowerCase().match(/\.([a-z0-9]+)$/)
  return m?.[1] || ''
}

export function kindDeArquivo(file: { name: string; type?: string }): AnexoKind {
  const ext = extDeNome(file.name)
  const mime = (file.type || MIME_BY_EXT[ext] || '').toLowerCase()
  if (mime.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif'].includes(ext)) {
    return 'image'
  }
  if (mime.includes('pdf') || ext === 'pdf') return 'pdf'
  if (ext === 'docx' || mime.includes('wordprocessingml')) return 'docx'
  if (ext === 'doc' || mime === 'application/msword') return 'doc'
  if (ext === 'xlsx' || mime.includes('spreadsheetml')) return 'xlsx'
  if (ext === 'xls' || mime.includes('ms-excel')) return 'xls'
  if (ext === 'csv' || mime === 'text/csv') return 'csv'
  if (ext === 'txt' || mime.startsWith('text/')) return 'txt'
  return 'other'
}

export function mimeEfetivo(file: File): string {
  if (file.type) return file.type
  return MIME_BY_EXT[extDeNome(file.name)] || 'application/octet-stream'
}

export function formatarTamanho(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function ehTipoAceito(file: { name: string; type?: string }): boolean {
  const kind = kindDeArquivo(file)
  return kind !== 'other'
}
