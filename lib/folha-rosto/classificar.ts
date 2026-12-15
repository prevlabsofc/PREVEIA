/**
 * Classifica se o documento deve ter folha de rosto (peça processual).
 */

const NAO_PROCESSUAL = new Set([
  'requerimento-inss',
  'recurso-administrativo',
  'pedido-reconsideracao',
  'carta-preposicao',
  'procuracao-inss',
  'contrato-honorarios-exito',
  'contrato-honorarios-fixo',
  'contrato-honorarios',
  'contrato-servicos',
  'declaracao-hipossuficiencia',
  'relatorio-audiencia',
  'relatorio-conferencia',
  'autodeclaracao',
  'cartilha',
  'procuracao',
  'recurso-crps',
  'outros',
])

const PROCESSUAL_PREFIXOS = [
  'salario-maternidade',
  'apos-',
  'aposentadoria',
  'auxilio',
  'bpc-',
  'bpc_',
  'pensao-morte',
  'seguro-defeso',
  'recurso-trf',
  'recurso-stj',
  'recurso-tnu',
  'revisao-beneficio',
  'peticao_',
  'peticao-',
]

/** Na dúvida → true (tratar como processual). */
export function isPecaProcessual(agentKey: string): boolean {
  const k = String(agentKey || '')
    .trim()
    .toLowerCase()
  if (!k) return true
  if (NAO_PROCESSUAL.has(k)) return false
  if (k.startsWith('contrato')) return false
  if (k.startsWith('procuracao')) return false
  for (const p of PROCESSUAL_PREFIXOS) {
    if (k === p || k.startsWith(p)) return true
  }
  // Tipos canônicos da folha
  if (
    [
      'seguro-defeso',
      'salario-maternidade',
      'aposentadoria-rural',
      'aposentadoria',
      'bpc',
      'auxilio',
    ].includes(k)
  ) {
    return true
  }
  return true
}

export type ClassificacaoDocumento =
  | 'peca_processual'
  | 'nao_processual'

export function classificarDocumento(
  agentKey: string,
): ClassificacaoDocumento {
  return isPecaProcessual(agentKey) ? 'peca_processual' : 'nao_processual'
}
