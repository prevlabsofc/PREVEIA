/**
 * 1–2 petições-modelo curtas para few-shot nas seções técnicas (temperatura baixa).
 * Sem dados reais de cliente — só estrutura.
 */

export const EXEMPLO_PETICAO_1 = `
EXCELENTÍSSIMO(A) SENHOR(A) DOUTOR(A) JUIZ(A) FEDERAL DA VARA DO JEF
SUBSEÇÃO JUDICIÁRIA DE {{cidade}}

{{nome}}, {{nacionalidade}}, {{estado_civil}}, {{profissao}}, CPF {{cpf}}, residente em {{endereco}}, por seu advogado, propõe AÇÃO PREVIDENCIÁRIA em face do INSS.

DOS FATOS
F1. Em {{der}}, a parte autora requereu o benefício NB {{nb}}, indeferido sob o motivo constante do processo administrativo.
F2. Os documentos acostados comprovam o preenchimento dos requisitos legais.

DO DIREITO
T1. O direito encontra amparo na legislação previdenciária vigente e na jurisprudência consolidada (somente citações da base jurídica).

DOS PEDIDOS
P1. A concessão do benefício desde a DIB {{dib}}, com reflexos legais.
`.trim()

export const EXEMPLO_PETICAO_2 = `
Estrutura mínima:
1) Endereçamento (fixo, sem IA)
2) Qualificação com placeholders {{nome}}, {{cpf}}, {{endereco}}
3) Fatos F1..Fn — só o que está nos dados/anexos
4) Fundamentação por teses T1..Tn com base legal da base jurídica
5) Pedidos P1..Pn cada um ligado a uma tese
6) Fecho/assinatura (fixo, sem IA)
`.trim()

export function blocoExemplosPrompt(): string {
  return `EXEMPLOS DE ESTRUTURA (não copie fatos; use placeholders para dados do cliente):
---
${EXEMPLO_PETICAO_1}
---
${EXEMPLO_PETICAO_2}`
}
