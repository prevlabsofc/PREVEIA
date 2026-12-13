# Relatório de impacto (RIPD) — minuta

**Minuta — validar com advogado antes de cobrar clientes.** Não substitui RIPD formal.

## Contexto

O Marple processa, por instrução de escritórios previdenciários, dados que **podem ser de saúde** (laudos, perícias, CNIS). Isso é tratamento de dado sensível (art. 5º, II, e art. 11 da LGPD — interpretação a validar).

## Necessidade e proporcionalidade (rascunho)

- Sem esses dados o produto de petição previdenciária não funciona.
- Minimização: memória da IA sanitiza PII; analytics mascarado; Sentry com scrubbing; arquivos por URL assinada.

## Riscos (rascunho)

| Risco | Mitigação no código | Residual |
|-------|---------------------|----------|
| Vazamento de laudo por URL pública | Buckets de cliente privados + signed URL | Configuração de bucket no projeto |
| Treino indevido de modelo | Marple não treina; envio só API | Política Anthropic TODO-VALIDAR |
| Acesso interno indevido | RLS, log de documento sensível | Precisa migration `acao` em produção |
| Backup restaurar dado apagado | Ciclo de 7 dias documentado | Restauração de desastre |
| Analytics com PII | Consentimento + mask | Erro de implementação |

## Conclusão minuta

Há alto impacto potencial. Medidas técnicas existem; medidas organizacionais (contratos, DPO real, RIPD assinado) estão na lista do Kauã e do advogado.
