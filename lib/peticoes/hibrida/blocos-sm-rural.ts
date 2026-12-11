/**
 * Blocos FIXOS da petição híbrida — Salário-Maternidade Segurada Especial Rural.
 * A IA gera apenas: síntese dos fatos, argumentação do caso e ajustes nos pedidos.
 * Variáveis {{snake_case}} são preenchidas localmente antes da montagem.
 */

// REVISÃO JURÍDICA: Fernando
export const BLOCO_FIXO_ENDEREAMENTO = `
<<<ENDERECO>>>
AO JUÍZO FEDERAL DO JUIZADO ESPECIAL FEDERAL DA SUBSEÇÃO JUDICIÁRIA DE {{subsecao}}
<<<END_ENDERECO>>>
`.trim()

// REVISÃO JURÍDICA: Fernando
export const BLOCO_FIXO_QUALIFICACAO = `
<<<QUALIFICACAO>>>
{{nome_autor}}, {{nacionalidade}}, {{estado_civil}}, {{profissao}}, portador(a) do CPF nº {{cpf}}, residente e domiciliado(a) em {{endereco_completo}}, por intermédio de seu(sua) advogado(a) infra-assinado(a), com escritório profissional em {{endereco_escritorio}}, onde recebe intimações, vem, respeitosamente, à presença de Vossa Excelência, propor a presente
<<<END_QUALIFICACAO>>>
`.trim()

// REVISÃO JURÍDICA: Fernando
export const BLOCO_FIXO_TITULO = `
<<<TITULO>>>
AÇÃO DE CONCESSÃO DE SALÁRIO-MATERNIDADE
<<<END_TITULO>>>
<<<EM_FACE>>>
em face do INSTITUTO NACIONAL DO SEGURO SOCIAL — INSS, pelos fatos e fundamentos a seguir expostos.
<<<END_EM_FACE>>>
`.trim()

// REVISÃO JURÍDICA: Fernando
export const BLOCO_FIXO_FUNDAMENTACAO = `
<<<V_FUNDAMENTACAO>>>
DA FUNDAMENTAÇÃO JURÍDICA

O salário-maternidade é benefício previdenciário devido à segurada especial rural, nos termos do art. 71 da Lei nº 8.213/91, c/c art. 39, parágrafo único, da mesma lei, e art. 7º, XVIII, da Constituição Federal.

A segurada especial faz jus ao benefício independentemente de carência quando comprovado o exercício de atividade rural, individualmente ou em regime de economia familiar, no período imediatamente anterior ao parto (Tema 533/STJ; ADI 2.110 e 2.111).

A prova da atividade rural pode ser feita por início de prova material, complementada por prova testemunhal, nos termos da Súmula 149 do STJ e da legislação previdenciária aplicável.
<<<END_V>>>
`.trim()

// REVISÃO JURÍDICA: Fernando
export const BLOCO_FIXO_PEDIDOS_BASE = `
<<<VI_PEDIDOS>>>
DOS PEDIDOS

Diante do exposto, requer-se:
a) a concessão dos benefícios da justiça gratuita, se cabível;
b) a citação do INSS para, querendo, contestar a presente ação;
c) a procedência do pedido para condenar o INSS a conceder o salário-maternidade à parte autora, com o pagamento das parcelas devidas desde a data do requerimento administrativo (ou do parto, conforme o caso), acrescidas de juros e correção monetária na forma da lei;
d) a condenação do réu ao pagamento de honorários advocatícios, nos termos do art. 85 do CPC, quando aplicável;
e) a produção de todos os meios de prova em direito admitidos, em especial documental e testemunhal.
<<<END_VI>>>
`.trim()

// REVISÃO JURÍDICA: Fernando
export const BLOCO_FIXO_FECHO = `
<<<FECHAMENTO>>>
Nestes termos, pede deferimento.

{{local_data}}

_________________________________
{{nome_advogado}}
OAB/{{oab_uf}} {{oab_numero}}
<<<END_FECHAMENTO>>>
`.trim()

/** Resumo enviado à IA para amarrar fatos/argumentos aos blocos fixos. */
export const RESUMO_BLOCOS_FIXOS_PARA_IA = `
BLOCOS FIXOS JÁ PRESENTES NA PEÇA (NÃO reescreva integralmente; conecte-se a eles):
1. ENDEREÇAMENTO — JEF da subseção do domicílio da autora.
2. QUALIFICAÇÃO — partes e representação.
3. TÍTULO — Ação de concessão de salário-maternidade / em face do INSS.
4. FUNDAMENTAÇÃO LEGAL PADRÃO — arts. 71 e 39, p.u., Lei 8.213/91; CF art. 7º, XVIII; Tema 533/STJ; Súmula 149.
5. PEDIDOS PADRÃO — JG, citação, concessão do benefício, honorários, provas.
6. FECHO — local/data e assinatura.

Você DEVE gerar apenas:
- SÍNTESE DOS FATOS (quadro fático + narrativa objetiva do caso)
- ARGUMENTAÇÃO DO CASO (teses aplicadas aos fatos concretos; sem repetir a fundamentação legal genérica já fixa)
- AJUSTES NOS PEDIDOS (complementos específicos: NB, DIB, valor da causa, pedidos especiais do caso)

Se o caso fugir do padrão (ex.: carência, indeferimento por motivo atípico, parto múltiplo, óbito, etc.), você PODE complementar um bloco fixo — sinalize com a chave "ajustesBlocosFixos".
`.trim()

export const FLAG_PETICAO_HIBRIDA_SM_RURAL =
  'peticao_hibrida_salario_maternidade_rural'

export type BlocosIaHibrida = {
  sinteseFatos: string
  argumentacao: string
  ajustesPedidos: string
  /** Quando a IA complementa bloco fixo fora do padrão. */
  ajustesBlocosFixos?: Array<{ bloco: string; texto: string; motivo: string }>
}

export function montarPeticaoHibrida(opts: {
  vars: Record<string, string>
  ia: BlocosIaHibrida
}): string {
  const fill = (t: string) =>
    t.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (_, k: string) => opts.vars[k] || `[${k}]`)

  const partes = [
    '<<<SM_RURAL_V2>>>',
    fill(BLOCO_FIXO_ENDEREAMENTO),
    fill(BLOCO_FIXO_QUALIFICACAO),
    fill(BLOCO_FIXO_TITULO),
    '<<<II_QUADRO>>>',
    opts.ia.sinteseFatos.trim(),
    '<<<END_II>>>',
    '<<<V_FUNDAMENTACAO>>>',
    // fundamentação fixa + argumentação do caso
    fill(BLOCO_FIXO_FUNDAMENTACAO)
      .replace('<<<V_FUNDAMENTACAO>>>', '')
      .replace('<<<END_V>>>', '')
      .trim(),
    '\n\nDA ARGUMENTAÇÃO APLICADA AO CASO\n\n',
    opts.ia.argumentacao.trim(),
    '<<<END_V>>>',
    fill(BLOCO_FIXO_PEDIDOS_BASE)
      .replace('<<<VI_PEDIDOS>>>', '<<<VI_PEDIDOS>>>')
      .replace(
        '<<<END_VI>>>',
        `\n\n${opts.ia.ajustesPedidos.trim()}\n<<<END_VI>>>`,
      ),
  ]

  if (opts.ia.ajustesBlocosFixos?.length) {
    for (const a of opts.ia.ajustesBlocosFixos) {
      partes.push(
        `\n\n<!-- AJUSTE_BLOCO_FIXO:${a.bloco}|${a.motivo} -->\n${a.texto}\n`,
      )
    }
  }

  partes.push(fill(BLOCO_FIXO_FECHO))
  partes.push('<<<END_PLANILHA>>>')
  return partes.join('\n\n')
}
