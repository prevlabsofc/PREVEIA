/**
 * Definição das seções do fluxo de petição no chat IA Geral.
 * Espelha as seções do FormularioSmRural / modal de agentes.
 */

import {
  isAgenteSalarioMaternidade,
  isAgenteSmRural,
} from '@/lib/agentes/catalogo'
import type { EstiloPeticao } from '@/lib/peticao-export'

export type PeticaoChatStepId =
  | 'categoria'
  | 'agente'
  | 'cliente'
  | 'mae'
  | 'endereco'
  | 'atividade_rural'
  | 'filho'
  | 'processo'
  | 'dados_gerais'
  | 'provas'
  | 'complementos'
  | 'personalizacao'
  | 'resumo'
  | 'gerando'
  | 'resultado'

export type PeticaoFormStepStatus = 'pending' | 'active' | 'done'

export type PeticaoFormStepData = {
  kind: 'peticao_flow'
  step: PeticaoChatStepId
  status: PeticaoFormStepStatus
  grupoId?: number
  grupoLabel?: string
  agentKey?: string
  agentNome?: string
  formData?: Record<string, string>
  provas?: string[]
  contexto?: string
  observacoesCliente?: string
  corPeticao?: string
  estiloPeticao?: EstiloPeticao
  selectedClientId?: string
  /** Nomes dos arquivos anexados (sem data-URL — evita inflar jsonb). */
  imagensNomes?: string[]
  resultText?: string
  documentId?: string | null
  /** Dados extraídos de texto livre para conferência. */
  prefillFromText?: Record<string, string>
  error?: string
}

export type ChecklistItem = {
  id: PeticaoChatStepId
  label: string
}

const SECOES_SM_RURAL: ChecklistItem[] = [
  { id: 'cliente', label: 'Cliente' },
  { id: 'mae', label: 'Informações da mãe' },
  { id: 'endereco', label: 'Endereço' },
  { id: 'atividade_rural', label: 'Atividade rural' },
  { id: 'filho', label: 'Informações do filho' },
  { id: 'processo', label: 'Informações do processo' },
  { id: 'provas', label: 'Provas e documentos' },
  { id: 'complementos', label: 'Complementos' },
  { id: 'personalizacao', label: 'Personalização' },
  { id: 'resumo', label: 'Resumo' },
]

const SECOES_SM: ChecklistItem[] = [
  { id: 'cliente', label: 'Cliente' },
  { id: 'mae', label: 'Dados da segurada' },
  { id: 'filho', label: 'Informações do filho' },
  { id: 'processo', label: 'Informações do processo' },
  { id: 'provas', label: 'Provas e documentos' },
  { id: 'complementos', label: 'Complementos' },
  { id: 'personalizacao', label: 'Personalização' },
  { id: 'resumo', label: 'Resumo' },
]

const SECOES_GERAL: ChecklistItem[] = [
  { id: 'cliente', label: 'Cliente' },
  { id: 'dados_gerais', label: 'Dados do caso' },
  { id: 'provas', label: 'Provas e documentos' },
  { id: 'complementos', label: 'Complementos' },
  { id: 'personalizacao', label: 'Personalização' },
  { id: 'resumo', label: 'Resumo' },
]

export function secoesDoAgente(agentKey: string | undefined): ChecklistItem[] {
  if (!agentKey) return []
  if (isAgenteSmRural(agentKey)) return SECOES_SM_RURAL
  if (isAgenteSalarioMaternidade(agentKey)) return SECOES_SM
  return SECOES_GERAL
}

export function proximaSecao(
  agentKey: string,
  atual: PeticaoChatStepId,
): PeticaoChatStepId | null {
  const secoes = secoesDoAgente(agentKey)
  const idx = secoes.findIndex(s => s.id === atual)
  if (idx < 0) return secoes[0]?.id ?? null
  return secoes[idx + 1]?.id ?? null
}

export function labelDaSecao(step: PeticaoChatStepId, agentKey?: string): string {
  if (step === 'categoria') return 'Categoria'
  if (step === 'agente') return 'Agente'
  if (step === 'gerando') return 'Gerando'
  if (step === 'resultado') return 'Petição gerada'
  return secoesDoAgente(agentKey).find(s => s.id === step)?.label || step
}

/** Detecta pedido explícito de gerar petição no chat. */
export function detectaIntencaoPeticao(texto: string): boolean {
  const t = String(texto || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
  if (!t) return false
  if (t === 'gerar peticao' || t === 'gerar petição') return true
  return (
    /\bgerar\s+(uma\s+)?peti[cç]?[aã]?o\b/.test(t) ||
    /\bquero\s+(uma\s+)?peti/.test(t) ||
    /\bfazer\s+(uma\s+)?peti/.test(t) ||
    /\bmontar\s+(uma\s+)?peti/.test(t) ||
    /\bpeticao\s+inicial\b/.test(t) ||
    /\bpedir\s+peti/.test(t)
  )
}

export const CHIP_GERAR_PETICAO = 'Gerar petição'

export const MARKER_DOCUMENT_ID = '[DOCUMENT_ID]'
