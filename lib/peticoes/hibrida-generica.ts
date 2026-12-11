/**
 * Petição previdenciária genérica: blocos fixos + 3 blocos gerados por IA (JSON).
 */

import { preencherModelo } from '@/lib/contratos/modelos'
import { textoQualificacaoInssFixa } from '@/lib/peticoes/inss'
import {
  formatarEnderecoAutorPeticao,
  formatarMunicipioUfAutor,
} from '@/lib/formatar-endereco'
import { formatarLocalData, resolverLocalAdvogado } from '@/lib/peticao-export'
import { buscarSubsecao, formatarSubsecaoUf } from '@/lib/jurisdicao/subsecoes'

export type BlocosFixosHibrida = {
  enderecamento: string
  qualificacao_partes: string
  fundamentacao_legal_padrao: string
  pedidos_padrao: string
  fecho_assinatura: string
}

export type BlocosVariaveisIa = {
  sintese_fatos: string
  argumentacao_especifica: string
  ajustes_pedidos: string
}

export type DadosMinimosPeticaoHibrida = {
  agentType?: string
  tituloAcao?: string
  motivo?: string
  formJson: string
}

export const BLOCO_FIXO_ENDERECAMENTO = `
EXCELENTÍSSIMO(A) SENHOR(A) DOUTOR(A) JUIZ(A) FEDERAL DA {{vara_ou_jef}}
SUBSEÇÃO JUDICIÁRIA DE {{subsecao}}
`.trim()

export const BLOCO_FIXO_QUALIFICACAO = `
{{nome_autor}}, {{nacionalidade}}, {{estado_civil}}, {{profissao}}, inscrito(a) no CPF sob o nº {{cpf}}, RG nº {{rg}}, residente e domiciliado(a) em {{endereco_autor}}, por seu(sua) advogado(a) que esta subscreve (procuração anexa), com escritório profissional em {{endereco_advogado}}, onde recebe intimações, vem, respeitosamente, à presença de Vossa Excelência, propor a presente

{{titulo_acao}}

{{em_face_inss}}
`.trim()

export const BLOCO_FIXO_FUNDAMENTACAO = `
DO DIREITO

O benefício pleiteado encontra amparo na Constituição Federal, na Lei nº 8.213/91 e na jurisprudência dos Tribunais Superiores aplicável à matéria previdenciária.

A parte autora cumpre os requisitos legais e normativos para a concessão do benefício, conforme demonstrado na narrativa fática e na documentação acostada.

O INSS, ao indeferir ou omitir-se no deferimento, viola o princípio da legalidade e o direito fundamental à previdência social (art. 6º e art. 194, CF/88).
`.trim()

export const BLOCO_FIXO_PEDIDOS = `
DOS PEDIDOS

Ante o exposto, requer:
a) a concessão dos benefícios da justiça gratuita, se cabível;
b) a citação do INSS para, querendo, apresentar contestação;
c) a produção de provas em direito admitidas, especialmente documental e, se necessário, pericial e testemunhal;
d) a procedência do pedido para condenar o réu ao pagamento do benefício pleiteado, com correção e juros na forma da lei;
e) a condenação do réu ao pagamento de honorários advocatícios e custas, na forma legal.

Dá-se à causa o valor de R$ {{valor_causa}}.
`.trim()

export const BLOCO_FIXO_FECHO = `
Termos em que,
Pede deferimento.

{{local_data}}

{{nome_advogado}}
OAB/{{oab_uf}} {{oab_numero}}
`.trim()

function ler(fd: Record<string, unknown>, ...keys: string[]): string {
  for (const k of keys) {
    const v = fd[k]
    if (v != null && String(v).trim()) return String(v).trim()
  }
  return ''
}

export function montarVariaveisFixas(opts: {
  formData: Record<string, unknown>
  lawyer: Record<string, unknown>
  clientName: string
  agentType?: string
}): Record<string, string> {
  const fd = opts.formData
  const adv = opts.lawyer
  const ufAutor = ler(fd, 'autor_uf', 'uf', 'state', 'estado').toUpperCase()
  const munAutor = ler(fd, 'autor_municipio', 'municipio', 'cidade', 'city')
  const subsecao =
    formatarSubsecaoUf(ler(fd, 'subsecao_judiciaria', 'subsecao'), ufAutor) ||
    buscarSubsecao(munAutor, ufAutor) ||
    '[Subseção]'
  const enderecoAutor = formatarEnderecoAutorPeticao(fd as Record<string, string>)
  const local = resolverLocalAdvogado(adv)
  const tituloAcao =
    ler(fd, 'titulo_acao', 'tipo_acao', 'beneficio') ||
    (opts.agentType ? opts.agentType.replace(/-/g, ' ').toUpperCase() : 'AÇÃO PREVIDENCIÁRIA')

  return {
    vara_ou_jef: ler(fd, 'vara', 'juizado') || 'Vara do Juizado Especial Federal',
    subsecao,
    nome_autor: ler(fd, 'nome', 'nome_autor') || opts.clientName,
    nacionalidade: ler(fd, 'nacionalidade') || 'brasileiro(a)',
    estado_civil: ler(fd, 'estado_civil') || 'estado civil não informado',
    profissao: ler(fd, 'profissao', 'profession') || 'profissão não informada',
    cpf: ler(fd, 'cpf') || 'não informado',
    rg: ler(fd, 'rg') || 'não informado',
    endereco_autor: enderecoAutor || formatarMunicipioUfAutor(fd as Record<string, string>),
    endereco_advogado:
      ler(fd, 'endereco_escritorio') ||
      [adv.endereco_logradouro, adv.endereco_numero, adv.endereco_bairro]
        .filter(Boolean)
        .join(', ') ||
      'endereço profissional do advogado',
    titulo_acao: tituloAcao,
    em_face_inss: textoQualificacaoInssFixa(String(adv.endereco_citacao_inss || '')),
    valor_causa: ler(fd, 'valor_causa', 'valor_da_causa') || '1.000,00',
    local_data: formatarLocalData(adv),
    nome_advogado: String(adv.name || adv.nome_completo || 'Advogado(a)'),
    oab_uf: String(fd.oab_uf || adv.oab_uf || ufAutor || '[UF]'),
    oab_numero: String(fd.oab_number || adv.oab_number || ''),
  }
}

export function montarBlocosFixosPreenchidos(opts: {
  formData: Record<string, unknown>
  lawyer: Record<string, unknown>
  clientName: string
  agentType?: string
}): BlocosFixosHibrida {
  const vars = montarVariaveisFixas(opts)
  return {
    enderecamento: preencherModelo(BLOCO_FIXO_ENDERECAMENTO, vars),
    qualificacao_partes: preencherModelo(BLOCO_FIXO_QUALIFICACAO, vars),
    fundamentacao_legal_padrao: preencherModelo(BLOCO_FIXO_FUNDAMENTACAO, vars),
    pedidos_padrao: preencherModelo(BLOCO_FIXO_PEDIDOS, vars),
    fecho_assinatura: preencherModelo(BLOCO_FIXO_FECHO, vars),
  }
}

export function montarPeticaoHibrida(
  fixedParts: BlocosFixosHibrida,
  aiParts: BlocosVariaveisIa,
): string {
  const sintese = String(aiParts.sintese_fatos || '').trim()
  const arg = String(aiParts.argumentacao_especifica || '').trim()
  const ajustes = String(aiParts.ajustes_pedidos || '').trim()

  const pedidos =
    ajustes.length > 0
      ? `${fixedParts.pedidos_padrao}\n\n${ajustes}`
      : fixedParts.pedidos_padrao

  return [
    fixedParts.enderecamento,
    '',
    fixedParts.qualificacao_partes,
    '',
    'DOS FATOS',
    '',
    sintese,
    '',
    fixedParts.fundamentacao_legal_padrao,
    '',
    'DA ARGUMENTAÇÃO',
    '',
    arg,
    '',
    pedidos,
    '',
    fixedParts.fecho_assinatura,
  ]
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

const SYSTEM_BLOCOS_VARIAVEIS = `Você redige apenas trechos variáveis de petições previdenciárias brasileiras.
Responda EXCLUSIVAMENTE com um objeto JSON válido (sem markdown, sem texto antes ou depois) com as chaves:
- "sintese_fatos": narrativa fática objetiva em português forense (3–8 parágrafos), apenas fatos do formulário;
- "argumentacao_especifica": argumentação jurídica do caso (3–6 parágrafos), sem inventar fatos;
- "ajustes_pedidos": parágrafos ou alíneas extras de pedidos específicos ao caso (pode ser string vazia se o padrão bastar).

Não use colchetes de placeholder. Não cite leis fictícias.`

export function promptParaBlocosVariaveis(dados: DadosMinimosPeticaoHibrida): {
  system: { cacheable: string; dynamic: string }
  user: string
} {
  return {
    system: {
      cacheable: SYSTEM_BLOCOS_VARIAVEIS,
      dynamic: `Tipo de peça / agente: ${dados.agentType || 'petição previdenciária genérica'}
Título sugerido: ${dados.tituloAcao || 'não informado'}
Motivo / contexto: ${(dados.motivo || '').slice(0, 1500) || 'n/a'}`,
    },
    user: `Com base SOMENTE nos dados abaixo, produza o JSON com os 3 blocos variáveis.

${dados.formJson}`,
  }
}

export function parseBlocosVariaveisIa(raw: string): BlocosVariaveisIa {
  const trimmed = raw.trim()
  const jsonMatch = trimmed.match(/\{[\s\S]*\}/)
  const jsonStr = jsonMatch ? jsonMatch[0] : trimmed
  try {
    const obj = JSON.parse(jsonStr) as Record<string, unknown>
    return {
      sintese_fatos: String(obj.sintese_fatos ?? ''),
      argumentacao_especifica: String(obj.argumentacao_especifica ?? ''),
      ajustes_pedidos: String(obj.ajustes_pedidos ?? ''),
    }
  } catch {
    return {
      sintese_fatos: trimmed.slice(0, 4000),
      argumentacao_especifica: '',
      ajustes_pedidos: '',
    }
  }
}