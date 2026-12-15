import type { EstiloPeticao } from '@/lib/peticao-export'

/** Estado completo do formulário de uma peça (um caso). */
export type DadosRascunhoPeca = {
  formData: Record<string, string>
  provas: string[]
  contexto: string
  observacoesCliente: string
  estiloPeticao: EstiloPeticao
  corPeticao: string
  selectedClientId: string
  subsecaoManual?: boolean
}

export type RascunhoPecaResumo = {
  id: string
  tipo_peca: string
  titulo: string
  campos_faltando: number
  updated_at: string
  cliente_nome: string | null
}

export type RascunhoPecaDetalhe = RascunhoPecaResumo & {
  dados: DadosRascunhoPeca
}