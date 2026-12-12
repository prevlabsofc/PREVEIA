/** Tipos dos modelos pessoais (clonagem DOCX/PDF — Marple). */

export type VisibilidadeModeloPessoal = 'privado' | 'escritorio'

export type StatusModeloPessoal = 'rascunho' | 'aprovado' | 'arquivado'

export type VariavelModeloPessoal = {
  /** Chave snake_case sem chaves — ex.: cliente_nome → {{cliente_nome}} */
  chave: string
  rotulo: string
  /** Trecho literal encontrado no original (para substituição). */
  valor_exemplo?: string
  /** Origem sugerida: cliente | processo | advogado | manual */
  origem?: 'cliente' | 'processo' | 'advogado' | 'manual' | string
  /** Mapeamento opcional para chave canônica de lib/modelos/variaveis.ts */
  mapa_canonico?: string | null
  /**
   * true (padrão) = campo variável a preencher;
   * false = texto fixo (não vira {{marcador}} / não pede no preenchimento).
   */
  variavel?: boolean
}

export type OrigemArquivoModelo = 'docx' | 'pdf' | 'pdf_escaneado' | 'outro'

/** Como o modelo do escritório foi criado (migration 20261221_R). */
export type OrigemCriacaoModelo =
  | 'clone_chat'
  | 'criar_chat'
  | 'manual'
  | 'upload'
  | 'duplicar'

/** Regra do que a IA deve / não deve escrever em uma seção. */
export type RegraSecaoModelo = {
  id: string
  titulo: string
  /** O que a IA DEVE escrever / incluir nesta seção. */
  deve: string
  /** O que a IA NÃO deve inventar / alterar nesta seção. */
  nao_deve: string
}

export type ModeloPessoalUso = {
  id: string
  modelo_id: string
  lawyer_id: string
  client_id: string | null
  document_id: string | null
  task_id: string | null
  titulo: string | null
  formato: 'docx' | 'pdf' | 'zip'
  created_at: string
  /** Join opcional */
  cliente_nome?: string | null
}

export type ModeloPessoal = {
  id: string
  lawyer_id: string
  autor_id: string | null
  office_id: string | null
  nome: string
  titulo?: string | null
  tipo?: string | null
  categoria?: string | null
  conteudo: string
  compartilhado?: boolean
  visibilidade: VisibilidadeModeloPessoal
  arquivo_original_path: string | null
  arquivo_original_nome: string | null
  arquivo_mime: string | null
  arquivo_template_path: string | null
  preview_original: string | null
  preview_clone: string | null
  variaveis: VariavelModeloPessoal[]
  versao: number
  status: StatusModeloPessoal
  aviso_pdf: boolean
  origem_arquivo?: OrigemArquivoModelo | null
  revisao_visual_confirmada?: boolean
  pdf_escaneado?: boolean
  usos_count?: number
  /** Regras por seção (IA) — migration 20261221_R. */
  regras_secoes?: RegraSecaoModelo[]
  beneficio?: string | null
  origem_criacao?: OrigemCriacaoModelo | string | null
  created_at: string
  updated_at: string
  /** Join opcional — nome do autor para UI "Modelo de {nome}". */
  autor_nome?: string | null
}

export type ModeloPessoalVersao = {
  id: string
  modelo_id: string
  versao: number
  autor_id: string
  arquivo_template_path: string | null
  preview_clone: string | null
  variaveis: VariavelModeloPessoal[]
  conteudo: string | null
  nota: string | null
  created_at: string
}

export type ResultadoClonagem = {
  previewOriginal: string
  previewClone: string
  templateBuffer: Buffer | null
  variaveis: VariavelModeloPessoal[]
  avisoPdf: boolean
  pdfEscaneado: boolean
  origemArquivo: OrigemArquivoModelo
  mimeTemplate: string
}

export const BUCKET_MODELOS_PESSOAIS = 'modelos-pessoais'

export function rotuloAutorModelo(nome: string | null | undefined): string {
  const n = (nome || '').trim()
  return n ? `Modelo de ${n}` : 'Modelo pessoal'
}

export function tokenVariavelPessoal(chave: string): string {
  return `{{${chave}}}`
}
