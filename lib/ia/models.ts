/**
 * Reexporta constantes de modelo / preço.
 * Fonte canônica: `lib/ia/modelos.ts` (MODELO_CHAT, MODELO_AUX, MODELO_PETICAO).
 */

export {
  MODELO_CHAT,
  MODELO_AUX,
  MODELO_PETICAO,
  MODELO_PRINCIPAL,
  MODELO_RAPIDO,
  MODELO_HAIKU,
  PRECOS_USD_POR_1M,
  USD_PARA_BRL,
  LIMITE_TOKENS_HAIKU_FAIXA_BAIXA,
  LIMITE_TOKENS_COMPACTAR,
  LIMITE_TOKENS_ALERTA,
  CHAT_ULTIMAS_MSGS,
  CHAT_ULTIMAS_APOS_COMPACTAR,
  CHARS_POR_PARTE_PDF,
  CUSTO_MAX_PREVISTO_BRL,
  precosDoModelo,
  estimarCustoUsd,
  estimarCustoBrl,
  custoMaxPrevistoPlano,
} from '@/lib/ia/modelos'
