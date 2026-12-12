/**
 * Tipos de `documents.agent_type` usados para contratos e procurações.
 *
 * Reaproveita os mesmos rótulos já cadastrados no catálogo de /agentes
 * (grupo "Documentos do Escritório") e o fluxo dedicado de /contratos
 * — todos gravam na mesma tabela `documents`.
 */

export const CONTRATO_AGENT_TYPE = 'contrato'
export const PROCURACAO_AGENT_TYPE = 'procuracao'

export const CONTRATO_HONORARIOS_EXITO_AGENT_TYPE = 'contrato-honorarios-exito'
export const CONTRATO_HONORARIOS_FIXO_AGENT_TYPE = 'contrato-honorarios-fixo'
export const CONTRATO_HONORARIOS_MISTO_AGENT_TYPE = 'contrato-honorarios-misto'

export type TipoHonorarioContrato = 'percentual' | 'fixo' | 'misto' | 'mesclado'

export function agentTypeContratoHonorarios(tipoHonorario: string): string {
  if (tipoHonorario === 'fixo') return CONTRATO_HONORARIOS_FIXO_AGENT_TYPE
  if (tipoHonorario === 'misto' || tipoHonorario === 'mesclado') {
    return CONTRATO_HONORARIOS_MISTO_AGENT_TYPE
  }
  return CONTRATO_HONORARIOS_EXITO_AGENT_TYPE
}

/** Identifica qualquer documento de contrato de honorários, de qualquer origem. */
export function ehContratoHonorarios(agentType?: string | null): boolean {
  return (
    typeof agentType === 'string' &&
    (agentType === CONTRATO_AGENT_TYPE ||
      agentType.startsWith('contrato-honorarios') ||
      agentType === 'modelo-contrato-honorarios')
  )
}

/** Contratos gerados a partir de modelos editáveis (serviços ou honorários). */
export function ehContratoModelo(agentType?: string | null): boolean {
  return (
    typeof agentType === 'string' &&
    (agentType === 'modelo-contrato-servicos' ||
      agentType === 'modelo-contrato-honorarios')
  )
}

/** Qualquer contrato (honorários clássicos, fluxo /contratos ou modelos). */
export function ehContratoDocumento(agentType?: string | null): boolean {
  return ehContratoHonorarios(agentType) || ehContratoModelo(agentType)
}

/** Procuração (fluxo /contratos ou catálogo). */
export function ehProcuracaoDocumento(agentType?: string | null): boolean {
  return (
    typeof agentType === 'string' &&
    (agentType === PROCURACAO_AGENT_TYPE ||
      agentType === 'procuracao-inss' ||
      agentType.startsWith('procuracao'))
  )
}

export function rotuloTipoContratoHonorarios(agentType?: string | null): string {
  if (agentType === CONTRATO_AGENT_TYPE) return 'Contrato de Honorários'
  if (agentType === CONTRATO_HONORARIOS_FIXO_AGENT_TYPE) return 'Contrato de Honorários (Fixo)'
  if (agentType === CONTRATO_HONORARIOS_MISTO_AGENT_TYPE) {
    return 'Contrato de Honorários (Mesclado)'
  }
  if (agentType === CONTRATO_HONORARIOS_EXITO_AGENT_TYPE) {
    return 'Contrato de Honorários (Percentual)'
  }
  if (agentType === 'modelo-contrato-servicos') return 'Prestação de serviços'
  if (agentType === 'modelo-contrato-honorarios') return 'Contrato de Honorários (modelo)'
  if (ehProcuracaoDocumento(agentType)) return 'Procuração'
  return 'Contrato'
}

export function rotuloTipoDocumentoEscritorio(agentType?: string | null): string {
  if (ehProcuracaoDocumento(agentType)) return 'Procuração'
  return rotuloTipoContratoHonorarios(agentType)
}
