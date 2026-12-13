/**
 * Monta contrato/procuração a partir dos modelos fixos (sem IA).
 */

import {
  MODELO_CONTRATO_HONORARIOS,
  MODELO_PROCURACAO,
  preencherModelo,
  type VariaveisContratoModelo,
} from '@/lib/contratos/modelos'
import {
  formatarCepDocumento,
  formatarCpfDocumento,
} from '@/lib/mascaras-documento'
import { rotulosPoderes } from '@/lib/contratos/poderes-procuracao'
import {
  montarClausulaBaseLegalOab,
  montarClausulaHonorarios,
  montarClausulaPrazo,
  type HonorariosFormState,
} from '@/lib/contratos/honorarios-form'

export type DadosGeracaoContrato = {
  nomeCliente: string
  cpfCliente?: string
  estadoCivil?: string
  profissao?: string
  enderecoCliente?: string
  cidadeCliente?: string
  ufCliente?: string
  cepCliente?: string
  nomeAdvogado: string
  cpfAdvogado?: string
  oabNumero: string
  /** OAB pela UF do cliente (quando disponível). */
  oabUf: string
  nomeEscritorio: string
  enderecoEscritorio?: string
  cidadeEscritorio?: string
  ufEscritorio?: string
  tipoAcao: string
  descricaoServicos?: string
  tipoHonorario: 'percentual' | 'fixo' | 'misto' | 'mesclado' | string
  percentual?: string
  valorFixo?: string
  prazo?: string
  comarca?: string
  poderesIds?: string[]
  /** Formulário enriquecido (reformulação). Se presente, prevalece na cláusula. */
  honorarios?: HonorariosFormState
  oabTabelaAno?: number | null
  oabTabelaNome?: string | null
}

function clausulaHonorariosLegado(d: DadosGeracaoContrato): string {
  const tipo = d.tipoHonorario === 'misto' ? 'mesclado' : d.tipoHonorario
  if (tipo === 'fixo') {
    return `Os honorários advocatícios contratuais são fixados em ${d.valorFixo || '[valor]'}, a serem pagos nas condições acordadas entre as partes.

Parágrafo único. Os honorários de sucumbência, quando deferidos judicialmente, pertencem exclusivamente ao(à) Advogado(a) e são pagos pela parte vencida, nos termos do art. 23 do Estatuto da Advocacia (Lei nº 8.906/94). Tais verbas NÃO integram a base de cálculo dos honorários contratuais cobrados do(a) Cliente neste instrumento.`
  }
  if (tipo === 'mesclado') {
    return `Os honorários advocatícios contratuais são mistos: valor fixo de ${d.valorFixo || '[valor]'} acrescido de ${d.percentual || '[%]'}% sobre o proveito econômico obtido (excluída a sucumbência).

Parágrafo único. Os honorários de sucumbência, quando deferidos judicialmente, pertencem exclusivamente ao(à) Advogado(a) e são pagos pela parte vencida, nos termos do art. 23 do Estatuto da Advocacia (Lei nº 8.906/94). Tais verbas NÃO integram a base de cálculo dos honorários contratuais cobrados do(a) Cliente neste instrumento.`
  }
  return `Os honorários advocatícios contratuais correspondem a ${d.percentual || '[%]'}% sobre o proveito econômico obtido com a causa (excluída a sucumbência), nos termos deste contrato.

Parágrafo único. Os honorários de sucumbência, quando deferidos judicialmente, pertencem exclusivamente ao(à) Advogado(a) e são pagos pela parte vencida, nos termos do art. 23 do Estatuto da Advocacia (Lei nº 8.906/94). Tais verbas NÃO integram a base de cálculo dos honorários contratuais cobrados do(a) Cliente neste instrumento.`
}

function baseVars(d: DadosGeracaoContrato): VariaveisContratoModelo {
  const hoje = new Date().toLocaleDateString('pt-BR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
  const comarca =
    d.comarca ||
    (d.cidadeCliente && d.ufCliente
      ? `${d.cidadeCliente}/${d.ufCliente}`
      : d.cidadeEscritorio && d.ufEscritorio
        ? `${d.cidadeEscritorio}/${d.ufEscritorio}`
        : '[Comarca]')

  const h = d.honorarios
  const clausulaHonorarios = h
    ? montarClausulaHonorarios(h)
    : clausulaHonorariosLegado(d)

  const ufTabela = (h?.oabUfTabela || d.oabUf || 'XX').toUpperCase()
  const clausulaBaseLegal = montarClausulaBaseLegalOab({
    uf: ufTabela,
    ano: d.oabTabelaAno,
    nomeTabela: d.oabTabelaNome,
    itemAplicado: h?.oabItemAplicado,
  })

  const clausulaPrazo = h
    ? montarClausulaPrazo(h)
    : `O prazo estimado de tramitação/acompanhamento é de ${d.prazo || '12'} meses, sem prejuízo da continuidade dos serviços enquanto pendente a causa, salvo rescisão.`

  return {
    nome_cliente: d.nomeCliente,
    cpf_cliente: formatarCpfDocumento(d.cpfCliente) || 'Não informado',
    estado_civil: d.estadoCivil || 'estado civil não informado',
    profissao: d.profissao || 'profissão não informada',
    endereco_cliente: d.enderecoCliente || 'endereço não informado',
    cidade_cliente: d.cidadeCliente || '',
    uf_cliente: d.ufCliente || '',
    cep_cliente: formatarCepDocumento(d.cepCliente),
    nome_advogado: d.nomeAdvogado,
    cpf_advogado: formatarCpfDocumento(d.cpfAdvogado),
    oab_numero: d.oabNumero,
    oab_uf: d.oabUf,
    nome_escritorio: d.nomeEscritorio,
    endereco_escritorio: d.enderecoEscritorio || '',
    cidade_escritorio: d.cidadeEscritorio || d.cidadeCliente || '',
    uf_escritorio: d.ufEscritorio || d.ufCliente || d.oabUf,
    tipo_acao: d.tipoAcao,
    descricao_servicos:
      d.descricaoServicos ||
      h?.descricaoServico ||
      'Patrocínio da causa previdenciária acima indicada, incluindo elaboração de petição inicial, acompanhamento processual, recursos e atos necessários',
    clausula_honorarios: clausulaHonorarios,
    clausula_base_legal_oab: clausulaBaseLegal,
    clausula_prazo: clausulaPrazo,
    prazo: h?.semPrazoEstimado ? 'vigente até o fim do processo' : h?.prazoMeses || d.prazo || '12',
    comarca,
    data_extenso: hoje,
    nome_outorgante_assinatura: d.nomeCliente,
    poderes_lista: '',
  }
}

export function gerarContratoPorModelo(d: DadosGeracaoContrato): string {
  return preencherModelo(MODELO_CONTRATO_HONORARIOS, baseVars(d))
}

export function gerarProcuracaoPorModelo(d: DadosGeracaoContrato): string {
  const vars = baseVars(d)
  const rotulos = rotulosPoderes(d.poderesIds || [])
  vars.poderes_lista = rotulos.length
    ? rotulos.map((r, i) => `${i + 1}) ${r};`).join('\n')
    : '1) Os poderes gerais do foro;'
  return preencherModelo(MODELO_PROCURACAO, vars)
}

/** Mapa de variáveis para preencher modelo pessoal (DOCX clonado). */
export function variaveisParaModeloPessoal(
  d: DadosGeracaoContrato,
): Record<string, string> {
  return baseVars(d)
}
