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
  /** true só após /api/gerar-documento responder sucesso. */
  enviada?: boolean
  /** Aviso da memória da IA aplicada na geração. */
  memoriaAviso?: string | null
  /** Se false, gera sem injetar memória do advogado. */
  usarMemoria?: boolean
  /** Sugestão de modelo próprio para este tipo. */
  modeloProprioSugestao?: {
    id: string
    nome: string
    usos_count: number
  } | null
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

/** Mapeia campo de validação → etapa do fluxo (para “Preencher agora”). */
export function secaoDoCampo(
  campo: string,
  agentKey?: string,
): PeticaoChatStepId {
  const map: Record<string, PeticaoChatStepId> = {
    nome: 'cliente',
    cpf: 'mae',
    data_nascimento: 'mae',
    estado_civil: 'mae',
    profissao: 'mae',
    sexo_parte_autora: 'mae',
    autor_logradouro: 'endereco',
    autor_municipio: 'endereco',
    autor_uf: 'endereco',
    subsecao_judiciaria: 'endereco',
    periodo_segurado: 'atividade_rural',
    afastamento_gestacao: 'atividade_rural',
    forma_exercicio: 'atividade_rural',
    trabalho_fora_atividade_rural: 'atividade_rural',
    nome_crianca: 'filho',
    data_nascimento_crianca: 'filho',
    data_requerimento: 'processo',
    data_indeferimento: 'processo',
    nb: 'processo',
    motivo_inss: 'processo',
    protocolo_recurso: 'processo',
    data_recurso: 'processo',
    houve_recurso: 'processo',
  }
  const step = map[campo]
  if (!step) return 'resumo'
  const secoes = secoesDoAgente(agentKey)
  if (secoes.some(s => s.id === step)) return step
  // Agente geral: campos de mãe/processo caem em dados_gerais
  if (['mae', 'filho', 'processo', 'endereco', 'atividade_rural'].includes(step)) {
    if (secoes.some(s => s.id === 'dados_gerais')) return 'dados_gerais'
    if (secoes.some(s => s.id === 'cliente')) return 'cliente'
  }
  return secoes[0]?.id || 'resumo'
}

/** Detecta pedido de gerar/montar petição (explícito ou por tipo de benefício + dados). */
export function detectaIntencaoPeticao(texto: string): boolean {
  const t = String(texto || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
  if (!t) return false
  if (t === 'gerar peticao' || t === 'gerar petição') return true

  const pedidoExplicito =
    /\b(gerar|fazer|redigir|montar|escrever|elaborar)\s+(uma\s+)?peti/.test(t) ||
    /\bquero\s+(uma\s+)?peti/.test(t) ||
    /\bpedir\s+(uma\s+)?peti/.test(t) ||
    /\bpeticao\s+inicial\b/.test(t)

  if (pedidoExplicito) return true

  // Perguntas informativas (carência, requisitos, documentos…) → texto, não fluxo de petição
  const parecePergunta =
    /\?$/.test(t) ||
    /^(qual|quais|como|quando|quanto|onde|por\s*que|porque|o\s+que|me\s+explica|explique|requisitos|documentos|carencia|prazo)\b/.test(
      t,
    )
  if (parecePergunta) return false

  // Texto livre com benefício + (CPF ou nome de cliente)
  const temBeneficio =
    /salario[\s-]*maternidade/.test(t) ||
    /\bsm\s+rural\b/.test(t) ||
    /aposentadoria\s+rural/.test(t) ||
    /\bbpc\b|\bloas\b/.test(t) ||
    /auxilio[\s-]*doenca/.test(t) ||
    /seguro[\s-]*defeso|\bdefeso\b|seguro\s+do\s+pescador/.test(t)
  const beneficioWord =
    'auxilio|aposentadoria|salario|beneficio|bpc|loas|sm|doenca|inss|carencia|requisito'
  const temDados =
    /\bcpf\b/.test(t) ||
    /\d{3}\.?\d{3}\.?\d{3}-?\d{2}/.test(t) ||
    /(?:cliente|autora|autor)\s+[a-zà-ü]{2,}/.test(t) ||
    new RegExp(`(?:pra|para)\\s+(?:a\\s+|o\\s+|da\\s+|do\\s+)?(?!${beneficioWord})[a-zà-ü]{2,}`).test(
      t,
    ) ||
    /nasc(?:eu|imento)/.test(t)
  return temBeneficio && temDados
}

/** Texto sem conteúdo útil (só espaços/pontuação) — não enviar à IA. */
export function mensagemSemConteudoUtil(texto: string): boolean {
  const t = String(texto || '').trim()
  if (!t) return true
  return !/[0-9A-Za-zÀ-ÿ]/.test(t)
}

export const CHIP_GERAR_PETICAO = 'Gerar petição'

export const MARKER_DOCUMENT_ID = '[DOCUMENT_ID]'
