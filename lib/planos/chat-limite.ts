/**
 * @deprecated Preferir `@/lib/planos/plan-limite` (puro) e
 * `@/lib/planos/plan-limite.server` (HTTP/analytics: corpoChatLimiteAtingido,
 * respostaChatLimiteAtingido, resolverPodeAlterarPlano).
 * Mantido para imports legados do chat (CHAT_LIMIT_REACHED → PLAN_LIMIT_REACHED).
 */

export {
  PLAN_LIMIT_REACHED,
  PLAN_LIMIT_REACHED as CHAT_LIMIT_REACHED,
  type PlanLimitReachedBody,
  type PlanLimitReachedBody as ChatLimitReachedBody,
  type RecursoPlano,
  proximoPlanoAcima,
  cardProximoPlano,
  cardProximoPlanoQueAumenta,
  dataRenovacaoCotaMensal,
  formatarRenovaEmBr,
  ehPlanLimitReached,
  ehPlanLimitReached as ehChatLimitReached,
  normalizarPlanLimitPayload,
  RECURSO_LABEL,
  recursoTemPacoteAvulso,
  formatarLimiteRecurso,
} from '@/lib/planos/plan-limite'
