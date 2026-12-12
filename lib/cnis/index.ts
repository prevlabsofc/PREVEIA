/**
 * Exports seguros para Client Components.
 * PDF/Haiku: importar de `@/lib/cnis/server` (só em Route Handlers / server).
 */

export type {
  CnisVinculoExtraido,
  CnisRemuneracaoExtraida,
  CnisIndicadorExtraido,
  CnisExtracaoResultado,
} from './tipos'
export { INDICADORES_CNIS_CONHECIDOS } from './tipos'

export {
  normalizarTextoCnis,
  parsearTextoCnis,
  trechosDificeisParaHaiku,
} from './parsear'

export {
  cnisParaVinculosCalculo,
  competenciasComContribuicao,
  calcularCarenciaPorCompetencias,
  resumoCalculosCnis,
} from './para-vinculos'
