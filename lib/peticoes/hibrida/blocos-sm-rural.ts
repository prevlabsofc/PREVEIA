/**
 * Blocos FIXOS da petição híbrida — Salário-Maternidade Segurada Especial Rural.
 *
 * Modo híbrido (linha Fernando / SD V3):
 * - Matriz/estrutura fixa com [CAMPOS] preenchidos pelo sistema
 * - Blocos condicionais (recurso etc.) com renumeração automática
 * - IA escreve SÓ trechos do advogado (fatos, teses, síntese)
 *
 * // TODO matriz Fernando — não há .docx oficial de SM no repositório
 * (só Peticao_Matriz_*_V3 do Seguro-Defeso). Esta estrutura espelha a
 * petição atual + ordem lógica do Fernando. Blocos que precisam do texto
 * oficial dele: ver BLOCOS_PENDENTES_MATRIZ_FERNANDO no final deste arquivo.
 */

import { marcadorCompletar } from '@/lib/peticao/completar'

// TODO matriz Fernando
export const BLOCO_FIXO_ENDEREAMENTO = `
<<<ENDERECO>>>
AO JUÍZO FEDERAL DO JUIZADO ESPECIAL FEDERAL DA SUBSEÇÃO JUDICIÁRIA DE {{subsecao}}
<<<END_ENDERECO>>>
`.trim()

// TODO matriz Fernando
export const BLOCO_FIXO_QUALIFICACAO = `
<<<QUALIFICACAO>>>
{{nome_autor}}, {{nacionalidade}}, {{estado_civil}}, {{profissao}}, {{portador_a}} do CPF nº {{cpf}}, residente e domiciliad{{genero_a}} em {{endereco_completo}}, por intermédio de seu(sua) advogado(a) infra-assinado(a), com escritório profissional em {{endereco_escritorio}}, onde recebe intimações, vem, respeitosamente, à presença de Vossa Excelência, propor a presente
<<<END_QUALIFICACAO>>>
`.trim()

// TODO matriz Fernando
export const BLOCO_FIXO_TITULO = `
<<<TITULO>>>
AÇÃO ORDINÁRIA DE CONCESSÃO DE BENEFÍCIO PREVIDENCIÁRIO — SALÁRIO-MATERNIDADE RURAL
<<<SUBTITULO>>>
{{subtitulo}}
<<<END_TITULO>>>
<<<EM_FACE>>>
em face do INSTITUTO NACIONAL DO SEGURO SOCIAL — INSS, pelos fatos e fundamentos a seguir expostos.
<<<END_EM_FACE>>>
`.trim()

/** Questões processuais (competência, gratuidade, interesse de agir). */
// TODO matriz Fernando
export const BLOCO_FIXO_PRELIMINARES_BASE = `
<<<I_PRELIMINARES>>>
DA COMPETÊNCIA:
A competência é do Juizado Especial Federal da Subseção Judiciária do domicílio da parte autora, nos termos da legislação de regência.

DA GRATUIDADE DA JUSTIÇA:
A parte autora requer os benefícios da justiça gratuita, com fundamento no art. 5º, LXXIV, da Constituição Federal e na Lei nº 1.060/50, por não dispor de recursos para custear o processo sem prejuízo do próprio sustento.

DO INTERESSE DE AGIR:
O requerimento administrativo nº {{nb}} foi apresentado em {{der}}. O indeferimento de {{data_indeferimento}} configura resistência administrativa e interesse processual.
<<<END_I>>>
`.trim()

/** Bloco condicional: recurso administrativo (só se houve_recurso=sim). */
// TODO matriz Fernando — redação oficial
export const BLOCO_CONDICIONAL_RECURSO = `
DO RECURSO ADMINISTRATIVO:
A parte autora interpôs recurso administrativo nº {{numero_recurso}} em {{data_recurso}}, contra o indeferimento motivado por "{{motivo_inss}}", com decisão recursal em {{data_decisao_recursal}}, mantendo-se a negativa administrativa.
`.trim()

// TODO matriz Fernando — fundamentação jurídica padrão (qualidade SE, carência 10 meses, prova material+testemunhal)
export const BLOCO_FIXO_FUNDAMENTACAO = `
<<<V_FUNDAMENTACAO>>>
DA FUNDAMENTAÇÃO JURÍDICA

DA QUALIDADE DE SEGURADA ESPECIAL:
O salário-maternidade é benefício previdenciário devido à segurada especial rural, nos termos do art. 71 da Lei nº 8.213/91, c/c art. 39, parágrafo único, da mesma lei, e art. 7º, XVIII, da Constituição Federal.

DA CARÊNCIA:
A segurada especial faz jus ao benefício independentemente de carência quando comprovado o exercício de atividade rural, individualmente ou em regime de economia familiar, no período imediatamente anterior ao parto (Tema 533/STJ; ADI 2.110 e 2.111). Na linha subsidiária, observa-se a carência de 10 meses prevista no art. 25, III, da Lei nº 8.213/91, quando aplicável ao caso concreto.

DA PROVA MATERIAL E TESTEMUNHAL:
A prova da atividade rural pode ser feita por início de prova material, complementada por prova testemunhal, nos termos da Súmula 149 do STJ e da legislação previdenciária aplicável.
<<<END_V>>>
`.trim()

// TODO matriz Fernando
export const BLOCO_FIXO_PEDIDOS_BASE = `
<<<VI_PEDIDOS>>>
DOS PEDIDOS

Diante do exposto, requer-se:
i. as comunicações processuais em nome dos advogados constituídos, nos termos do art. 272, §5º, do CPC;
ii. a procedência do pedido para condenar o INSS a conceder o salário-maternidade à parte autora;
iii. a averbação do período de atividade rural no CNIS;
iv. a citação da ré e a juntada do processo administrativo (NB {{nb}});
v. o pagamento de 120 dias, com atualização nos termos do Manual de Cálculos da Justiça Federal, com incidência da taxa SELIC a partir de dezembro/2021, conforme art. 3º da EC nº 113/2021;
vi. a designação de audiência UNA;
vii. a concessão dos benefícios da justiça gratuita;
viii. o destaque de honorários contratuais de {{honorarios}}% em favor do escritório.
<<<END_VI>>>
`.trim()

// TODO matriz Fernando
export const BLOCO_FIXO_FECHO = `
<<<FECHAMENTO>>>
Protesta o alegado por todos os meios admitidos em direito, especialmente o depoimento pessoal da parte autora e das testemunhas que comparecerão em audiência, independente de intimação.

Dá-se à causa o valor de {{valor_causa}}, renunciando-se a eventual excedente da alçada do Juizado Especial Federal, especificamente para fins de fixação da competência.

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
Ordem lógica (Fernando): endereçamento → qualificação → questões processuais
(competência, gratuidade, interesse de agir) → fatos → direito → provas → pedidos → valor da causa → fecho.

1. ENDEREÇAMENTO — JEF da subseção do domicílio da autora.
2. QUALIFICAÇÃO — partes e representação.
3. TÍTULO — Ação de concessão de salário-maternidade / em face do INSS.
4. PRELIMINARES — competência, gratuidade, interesse de agir (+ recurso se houver).
5. FUNDAMENTAÇÃO LEGAL PADRÃO — qualidade de SE; carência; prova material+testemunhal;
   arts. 71 e 39, p.u., Lei 8.213/91; CF art. 7º, XVIII; Tema 533/STJ; Súmula 149.
6. PEDIDOS PADRÃO — comunicações, concessão, averbação CNIS, citação, 120 dias, UNA, JG, honorários.
7. FECHO — valor da causa, local/data e assinatura.

NÃO gere quadro sinóptico (vira folha de rosto).

Você DEVE gerar apenas:
- SÍNTESE DOS FATOS (linha do tempo narrativa objetiva do caso — sem inventar fatos)
- ARGUMENTAÇÃO / TESES do caso (aplicadas aos fatos; sem repetir a fundamentação genérica já fixa)
- AJUSTES NOS PEDIDOS (complementos específicos do caso, se houver)

Se o caso fugir do padrão, você PODE complementar um bloco fixo — sinalize com "ajustesBlocosFixos".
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

export type FlagsBlocosSm = {
  houveRecurso?: boolean | null
}

/**
 * Blocos cujo texto oficial ainda depende da matriz do Fernando (não há .docx SM).
 * Listar no final do trabalho / relatório.
 */
export const BLOCOS_PENDENTES_MATRIZ_FERNANDO = [
  'ENDEREÇAMENTO (redação oficial JEF)',
  'QUALIFICAÇÃO (flexões e fórmula de representação)',
  'PRELIMINARES — competência / gratuidade / interesse de agir',
  'BLOCO CONDICIONAL — recurso administrativo (ligar/desligar + renumeração)',
  'FUNDAMENTAÇÃO — qualidade de SE / carência 10 meses / prova material+testemunhal (texto oficial)',
  'PEDIDOS i–viii (redação oficial)',
  'FECHO + valor da causa (redação oficial)',
  'Matriz .docx SM (equivalente à Peticao_Matriz_*_V3 do Seguro-Defeso)',
] as const

function fillVars(t: string, vars: Record<string, string>): string {
  return t.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (_, k: string) => {
    const v = vars[k]
    if (v != null && String(v).trim()) return String(v).trim()
    return marcadorCompletar(k.replace(/_/g, ' '))
  })
}

function listaProvasMarcador(provas: string[] | undefined): string {
  const items = (provas || [])
    .map((p) => String(p || '').trim())
    .filter(Boolean)
  if (!items.length) {
    return '✓ Autodeclaração de segurado especial — art. 38-B, §2º, Lei 8.213/91'
  }
  return items
    .map((p) => (p.startsWith('✓') ? p : `✓ ${p}`))
    .join('\n')
}

export function montarPeticaoHibrida(opts: {
  vars: Record<string, string>
  ia: BlocosIaHibrida
  flags?: FlagsBlocosSm
  /** Provas marcadas no formulário (vão para <<<IV_PROVAS>>>). */
  provas?: string[]
}): string {
  const fill = (t: string) => fillVars(t, opts.vars)

  let preliminares = fill(BLOCO_FIXO_PRELIMINARES_BASE)
  if (opts.flags?.houveRecurso === true) {
    const extra = fill(BLOCO_CONDICIONAL_RECURSO)
    preliminares = preliminares.replace(
      '<<<END_I>>>',
      `${extra}\n<<<END_I>>>`,
    )
  }

  const partes = [
    '<<<SM_RURAL_V2>>>',
    fill(BLOCO_FIXO_ENDEREAMENTO),
    fill(BLOCO_FIXO_QUALIFICACAO),
    fill(BLOCO_FIXO_TITULO),
    preliminares,
    // Fatos (IA) — sem quadro sinóptico
    '<<<III_SINTESE_ANTES>>>',
    opts.ia.sinteseFatos.trim() || marcadorCompletar('síntese dos fatos'),
    '<<<END_III_ANTES>>>',
    '<<<III_SINTESE_DEPOIS>>>',
    '',
    '<<<END_III_DEPOIS>>>',
    // Direito (fixo + teses IA) — ordem Fernando: direito antes das provas
    '<<<V_FUNDAMENTACAO>>>',
    fill(BLOCO_FIXO_FUNDAMENTACAO)
      .replace('<<<V_FUNDAMENTACAO>>>', '')
      .replace('<<<END_V>>>', '')
      .trim(),
    '\n\nDA ARGUMENTAÇÃO APLICADA AO CASO\n\n',
    opts.ia.argumentacao.trim() || marcadorCompletar('argumentação do caso'),
    '<<<END_V>>>',
    // Provas do formulário
    '<<<IV_PROVAS>>>',
    listaProvasMarcador(opts.provas),
    '<<<END_IV>>>',
    '<<<IV_FECHO>>>',
    'As provas documentais constituem início de prova material da atividade rural, a ser complementada por prova testemunhal em audiência.',
    '<<<END_IV_FECHO>>>',
    fill(BLOCO_FIXO_PEDIDOS_BASE)
      .replace(
        '<<<END_VI>>>',
        opts.ia.ajustesPedidos.trim()
          ? `\n\n${opts.ia.ajustesPedidos.trim()}\n<<<END_VI>>>`
          : '\n<<<END_VI>>>',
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
