/**
 * Monta contrato/procuração a partir dos modelos fixos (sem IA).
 */

import {
  MODELO_CONTRATO_HONORARIOS,
  MODELO_PROCURACAO,
  preencherModelo,
  type VariaveisContratoModelo,
} from '@/lib/contratos/modelos'
import { rotulosPoderes } from '@/lib/contratos/poderes-procuracao'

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
  tipoHonorario: 'percentual' | 'fixo' | 'misto' | string
  percentual?: string
  valorFixo?: string
  prazo?: string
  comarca?: string
  poderesIds?: string[]
}

function clausulaHonorarios(d: DadosGeracaoContrato): string {
  if (d.tipoHonorario === 'fixo') {
    return `Os honorários advocatícios contratuais são fixados em ${d.valorFixo || '[valor]'}, a serem pagos nas condições acordadas entre as partes.`
  }
  if (d.tipoHonorario === 'misto') {
    return `Os honorários advocatícios contratuais são mistos: valor fixo de ${d.valorFixo || '[valor]'} acrescido de ${d.percentual || '[%]'}% sobre o proveito econômico obtido (excluída a sucumbência).`
  }
  return `Os honorários advocatícios contratuais correspondem a ${d.percentual || '[%]'}% sobre o proveito econômico obtido com a causa (excluída a sucumbência), nos termos deste contrato.`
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

  return {
    nome_cliente: d.nomeCliente,
    cpf_cliente: d.cpfCliente || 'Não informado',
    estado_civil: d.estadoCivil || 'estado civil não informado',
    profissao: d.profissao || 'profissão não informada',
    endereco_cliente: d.enderecoCliente || 'endereço não informado',
    cidade_cliente: d.cidadeCliente || '',
    uf_cliente: d.ufCliente || '',
    cep_cliente: d.cepCliente || '',
    nome_advogado: d.nomeAdvogado,
    cpf_advogado: d.cpfAdvogado || '',
    oab_numero: d.oabNumero,
    oab_uf: d.oabUf,
    nome_escritorio: d.nomeEscritorio,
    endereco_escritorio: d.enderecoEscritorio || '',
    cidade_escritorio: d.cidadeEscritorio || d.cidadeCliente || '',
    uf_escritorio: d.ufEscritorio || d.ufCliente || d.oabUf,
    tipo_acao: d.tipoAcao,
    descricao_servicos:
      d.descricaoServicos ||
      'Patrocínio da causa previdenciária acima indicada, incluindo elaboração de petição inicial, acompanhamento processual, recursos e atos necessários',
    clausula_honorarios: clausulaHonorarios(d),
    prazo: d.prazo || '12',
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
