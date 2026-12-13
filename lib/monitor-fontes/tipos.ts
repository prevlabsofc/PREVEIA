import type { ChaveValorOficial } from './constantes'

export type FonteTipo = 'api' | 'pagina' | 'rss'
export type FonteCategoria = 'valor' | 'norma' | 'jurisprudencia'
export type FonteFrequencia = 'diaria' | 'semanal'

export type FonteMonitorada = {
  id: string
  nome: string
  tipo: FonteTipo
  url: string
  categoria: FonteCategoria
  frequencia: FonteFrequencia
  ativo: boolean
  ultimo_hash: string | null
  ultima_checagem: string | null
  ultimo_erro: string | null
  erros_seguidos: number
  meta: Record<string, unknown>
  created_at: string
  updated_at: string
}

export type NivelMonitor = 'urgente' | 'importante' | 'informativo'

export type StatusMonitorItem =
  | 'pendente'
  | 'aprovado'
  | 'rejeitado'
  | 'aplicado_ia'
  | 'agendado'
  | 'desfeito'

export type MonitorItem = {
  id: string
  fonte_id: string | null
  categoria: FonteCategoria
  nivel: NivelMonitor
  titulo: string
  resumo: string | null
  o_que_mudou: string | null
  vigencia_inicio: string | null
  normas_afetadas: string[]
  fonte_url: string
  trecho: string
  status: StatusMonitorItem
  valor_chave: string | null
  valor_numero: number | null
  base_juridica_item_id: string | null
  valores_oficiais_id: string | null
  aprovado_por: string | null
  aprovado_em: string | null
  comentario: string | null
  rejeitado_por: string | null
  rejeitado_em: string | null
  meta: Record<string, unknown>
  lembrete_3d_em: string | null
  lembrete_7d_em: string | null
  created_at: string
  updated_at: string
}

export type StatusValorOficial =
  | 'vigente'
  | 'agendado'
  | 'desfeito'
  | 'pendente_aprovacao'

export type ValorOficial = {
  id: string
  chave: string
  valor: number
  vigencia_inicio: string
  fonte_url: string
  trecho: string
  status: StatusValorOficial
  aplicado_em: string | null
  aplicado_por: string
  versao_anterior: Record<string, unknown> | null
  monitor_item_id: string | null
  created_at: string
  updated_at: string
}

export type VersaoAnteriorValor = {
  id?: string
  chave: string
  valor: number
  vigencia_inicio: string
  fonte_url: string
  trecho: string
  status: StatusValorOficial
  aplicado_em: string | null
  aplicado_por: string
}

export type ResultadoChecagemValor =
  | { ok: true }
  | { ok: false; motivo: string }

export type ClassificacaoHaiku = {
  relevante: boolean
  motivo?: string
}

export type ClassificacaoSonnet = {
  resumo: string
  o_que_mudou: string
  vigencia_inicio: string | null
  normas_afetadas: string[]
  nivel: NivelMonitor
  titulo: string
  /** Obrigatório: link da fonte oficial. */
  fonte_url: string
  /** Obrigatório: trecho de onde saiu. */
  trecho: string
  valor_chave?: ChaveValorOficial | string | null
  valor_numero?: number | null
}

export type AuthMonitor = {
  userId: string
  isAdminConteudo: boolean
  isSuperAdmin: boolean
  /** Pode aprovar/rejeitar (admin_conteudo ou fallback). */
  podeAprovar: boolean
  /** Super admin em modo leitura (há admin_conteudo ativo). */
  somenteLeitura: boolean
  existeAdminConteudoAtivo: boolean
}

export type ResultadoRodadaMonitor = {
  ok: boolean
  fontesChecadas: number
  mudancas: number
  itensCriados: number
  valoresAplicadosIa: number
  valoresPendentes: number
  custoBrl: number
  limiteAtingido: boolean
  simulacao: boolean
  erros: string[]
  avisos: string[]
}
