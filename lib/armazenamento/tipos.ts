/** Tipos do armazenamento geral (espaço, lixeira, cotas por tipo). */

export const BUCKET_ARMAZENAMENTO = 'conversation-attachments' as const

export const LIXEIRA_DIAS = 30

/** Compressão de imagem no navegador. */
export const COMPRESSAO_IMG = {
  maxPx: 2000,
  qualidade: 0.8,
  /** Se já estiver abaixo disso e sem redimensionar, mantém o arquivo. */
  skipSeMenorQueBytes: 400_000,
} as const

export type TipoArquivoArmazenamento =
  | 'pdf'
  | 'imagem'
  | 'documento_gerado'
  | 'outro'

export type ContextoArmazenamento =
  | 'ia'
  | 'chat'
  | 'peticao'
  | 'cliente'
  | 'modelo'
  | 'prova'
  | 'outro'

export type ArquivoArmazenamento = {
  id: string
  lawyer_id: string
  office_id: string | null
  client_id: string | null
  bucket: string
  path: string
  nome: string
  mime: string
  size_bytes: number
  tipo: TipoArquivoArmazenamento
  contexto: ContextoArmazenamento
  deleted_at: string | null
  deleted_by: string | null
  created_at: string
  updated_at: string
}

export type UsoArmazenamento = {
  escopo: 'user' | 'office'
  user_id: string | null
  office_id: string | null
  bytes_usados: number
  bytes_pdf: number
  bytes_imagem: number
  bytes_documento: number
  bytes_outro: number
  limite_bytes: number
  pct: number
  aviso80: boolean
  aviso95: boolean
  cheio: boolean
  planId: string
  planNome: string
}

export type CotaMensalArmazenamento = {
  periodo: string
  pdf_count: number
  imagem_count: number
  paginas_leitura: number
  pdf_limite: number | null
  imagem_limite: number | null
  paginas_limite: number | null
}

export type NivelAvisoEspaco = 'ok' | 'aviso80' | 'aviso95' | 'cheio'

export const MSG_ESPACO_CHEIO =
  'Espaço cheio. Apague arquivos ou compre mais espaço'

export const HREF_GERENCIAR_ARMAZENAMENTO = '/configuracoes?tab=armazenamento'
export const HREF_COMPRAR_ESPACO = '/assinatura'
