/**
 * Regra ÚNICA de plano efetivo (front + servidor).
 *
 * Ordem:
 * 1. lawyers.is_super_admin → Enterprise, sem teste
 * 2. assinatura ativa (escritório/dono ou advogado) com current_period_end no futuro
 * 3. lawyers.plan gravado e diferente de teste
 * 4. só então teste (no prazo → trial; vencido → bloqueado)
 *
 * Membro de escritório herda o plano do escritório (exceto assinatura pessoal na prio 2).
 * Bloqueio da IA, cota, card Consumo e «Meu plano» leem desta regra.
 */

export {
  assinaturaPeriodoValido,
  ehAcessoBloqueadoPorTrial,
  obterPlanoEfetivo,
  obterPlanoEfetivoDoUsuario,
  planGravadoEhTeste,
  type OrigemPlanoEfetivo,
  type PlanoEfetivo,
  type ResolverPlanoUsuarioOpts,
} from '@/lib/planos/limites'
