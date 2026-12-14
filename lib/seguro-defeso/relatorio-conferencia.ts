/**
 * Reexport server/API do módulo de conferência (browser-safe).
 * Preferir `@/lib/seguro-defeso/conferencia` no cliente / index.
 * APIs e scripts podem importar daqui.
 */

export {
  CLASSIFICACAO_APTA,
  CLASSIFICACAO_PENDENTE,
  SCHEMA_RELATORIO_CONFERENCIA_HINT,
  extrairJsonRelatorio,
  montarRelatorioDeterministico,
  relatorioPermiteConfirmacao,
  validarRelatorioConferencia,
  type ClassificacaoConferencia,
  type EntradaRelatorioDeterministico,
  type RelatorioConferenciaSeguroDefeso,
} from '@/lib/seguro-defeso/conferencia'
