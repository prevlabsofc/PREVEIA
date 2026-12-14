/**
 * Constantes do modelo fixo Seguro-Defeso (Pescador Ribeirinho Rural V3).
 * Texto jurídico vem da matriz .docx — estas constantes só parametrizam layout/cálculo.
 */

export const AGENT_SEGURO_DEFESO = 'seguro-defeso-pescador-ribeirinho' as const

export const MARKER_SEGURO_DEFESO = '<<<SEGURO_DEFESO_V1>>>'

/** Período de defeso fixo no modelo 2025/2026. */
export const PERIODO_DEFESO_INICIO = '15/11/2025'
export const PERIODO_DEFESO_FIM = '15/03/2026'
export const PARCELAS_DEFESO = 4

/**
 * Salário mínimo aplicável ao demonstrativo (art. 1º do Decreto nº 12.797/2025).
 * Único ponto do código para este valor no Seguro-Defeso.
 * // TODO-INTEGRACAO: atualizar quando houver novo decreto / tabela oficial.
 */
export const SALARIO_MINIMO_DEFESO_2026 = 1621

/** Percentual padrão do pedido p) na matriz V3 (quando o campo opcional está vazio). */
export const PERCENTUAL_HONORARIOS_PADRAO_V3 = 30

export const TITULO_ACAO_SEGURO_DEFESO =
  'AÇÃO DE CONCESSÃO DE SEGURO-DESEMPREGO DO PESCADOR ARTESANAL (SEGURO-DEFESO 2025/2026), CUMULADA COM COBRANÇA DAS PARCELAS DEVIDAS'
