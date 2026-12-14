/**
 * Textos por tipo de petição (somente conteúdo — nunca estilo).
 */

import type { TipoFolhaRosto } from '@/lib/folha-rosto/tipos'

export type ItemProvaConfig = { key: string; label: string }

export type ConfigFolhaPorTipo = {
  tituloLinha3: string
  perfilMasculino: string
  perfilFeminino: string
  reu: string
  objetoAcao: string
  /** Campo livre na identificação (substitui linha "Defeso: …" do modelo SD). */
  linhaValorIdentificacao: (
    ctx: { dib?: string; especie?: string; defeso?: string },
  ) => string
  pedidoPrincipal: string
  pedidoSubsidiario: string
  provas: ItemProvaConfig[]
  temRequerimentoAdministrativo: boolean
  circunstanciaSupervenientePadrao?: string
}

const DEFESO_LINHA = 'Defeso: 15/11/25 a 15/03/26'

const PROVAS_SD: ItemProvaConfig[] = [
  { key: 'rgp', label: 'Registro Geral da Pesca' },
  { key: 'cei', label: 'Cadastro CEI' },
  { key: 'reapDaes', label: 'REAP 2025 e DAEs' },
  { key: 'historicoSd', label: 'Histórico de seguro-defeso' },
  { key: 'cnisCtps', label: 'CNIS e CTPS Digital' },
  { key: 'cadUnico', label: 'Cadastro Único' },
  { key: 'eleitoralTerritorial', label: 'Documentação eleitoral e territorial' },
  { key: 'administrativa', label: 'Documentação administrativa' },
]

const PROVAS_SM_RURAL: ItemProvaConfig[] = [
  { key: 'itr', label: 'ITR e documentos fiscais rurais' },
  { key: 'autodeclaracao', label: 'Autodeclaração de segurado especial' },
  { key: 'cnisCtps', label: 'CNIS e CTPS Digital' },
  { key: 'cadUnico', label: 'Cadastro Único' },
  { key: 'certidaoNascimento', label: 'Certidão de nascimento da criança' },
  { key: 'eleitoralTerritorial', label: 'Documentação eleitoral e territorial' },
  { key: 'administrativa', label: 'Documentação administrativa' },
]

const PROVAS_APOS_RURAL: ItemProvaConfig[] = [
  { key: 'cnisCtps', label: 'CNIS e CTPS Digital' },
  { key: 'cadUnico', label: 'Cadastro Único' },
  { key: 'eleitoralTerritorial', label: 'Documentação eleitoral e territorial' },
  { key: 'rural', label: 'Prova de atividade rural' },
  { key: 'administrativa', label: 'Documentação administrativa' },
]

const PROVAS_BPC: ItemProvaConfig[] = [
  { key: 'cadUnico', label: 'Cadastro Único' },
  { key: 'laudo', label: 'Laudo médico / avaliação social' },
  { key: 'cnisCtps', label: 'CNIS e documentação previdenciária' },
  { key: 'administrativa', label: 'Documentação administrativa' },
]

const PROVAS_AUXILIO: ItemProvaConfig[] = [
  { key: 'cnisCtps', label: 'CNIS e CTPS Digital' },
  { key: 'laudo', label: 'Laudo médico' },
  { key: 'cadUnico', label: 'Cadastro Único' },
  { key: 'administrativa', label: 'Documentação administrativa' },
]

const CONFIGS: Record<TipoFolhaRosto, ConfigFolhaPorTipo> = {
  'seguro-defeso': {
    tituloLinha3: 'Concessão de Seguro-Defeso 2025/2026',
    perfilMasculino: 'Pescador artesanal ribeirinho rural',
    perfilFeminino: 'Pescadora artesanal ribeirinha rural',
    reu: 'União Federal – Ministério do Trabalho e Emprego',
    objetoAcao:
      'Concessão de Seguro-Defeso 2025/2026 e cobrança das parcelas devidas',
    linhaValorIdentificacao: () => DEFESO_LINHA,
    pedidoPrincipal:
      'Concessão judicial do seguro-defeso 2025/2026, independentemente de nova entrevista quando comprovados os requisitos legais, com condenação da União ao pagamento das parcelas devidas e acréscimos legais',
    pedidoSubsidiario:
      'Anulação das decisões e reprocessamento em 30 dias, ou prazo judicial, com entrevista acessível, acompanhamento por pessoa de confiança e preservação da DER e dos efeitos financeiros',
    provas: PROVAS_SD,
    temRequerimentoAdministrativo: true,
    circunstanciaSupervenientePadrao:
      'O MPA anunciou a suspensão das entrevistas no ciclo então vigente (22/10/2026) para aperfeiçoamento, sem efeito retroativo presumido',
  },
  'salario-maternidade': {
    tituloLinha3: 'Concessão de Salário-Maternidade — Segurada Especial Rural',
    perfilMasculino: 'Segurado especial rural',
    perfilFeminino: 'Segurada especial rural',
    reu: 'Instituto Nacional do Seguro Social – INSS',
    objetoAcao:
      'Concessão de salário-maternidade rural e cobrança das parcelas devidas',
    linhaValorIdentificacao: ({ dib }) =>
      dib ? `DIB pretendida: ${dib}` : 'DIB pretendida: [data]',
    pedidoPrincipal:
      'Concessão judicial do salário-maternidade desde a DIB pretendida, com pagamento das parcelas devidas e acréscimos legais',
    pedidoSubsidiario:
      'Anulação do indeferimento administrativo e reprocessamento do requerimento em prazo razoável, preservando a DER e os efeitos financeiros',
    provas: PROVAS_SM_RURAL,
    temRequerimentoAdministrativo: true,
  },
  'aposentadoria-rural': {
    tituloLinha3: 'Concessão de Aposentadoria Rural',
    perfilMasculino: 'Segurado especial rural',
    perfilFeminino: 'Segurada especial rural',
    reu: 'Instituto Nacional do Seguro Social – INSS',
    objetoAcao: 'Concessão de aposentadoria rural por idade',
    linhaValorIdentificacao: ({ dib }) =>
      dib ? `DIB pretendida: ${dib}` : 'DIB pretendida: [data]',
    pedidoPrincipal:
      'Concessão judicial da aposentadoria rural desde a DIB pretendida, com pagamento dos valores em atraso e acréscimos legais',
    pedidoSubsidiario:
      'Anulação do indeferimento administrativo e reprocessamento do requerimento, com preservação da DER',
    provas: PROVAS_APOS_RURAL,
    temRequerimentoAdministrativo: true,
  },
  aposentadoria: {
    tituloLinha3: 'Concessão de Aposentadoria',
    perfilMasculino: 'Segurado do Regime Geral de Previdência Social',
    perfilFeminino: 'Segurada do Regime Geral de Previdência Social',
    reu: 'Instituto Nacional do Seguro Social – INSS',
    objetoAcao: 'Concessão de aposentadoria previdenciária',
    linhaValorIdentificacao: ({ dib }) =>
      dib ? `DIB pretendida: ${dib}` : 'DIB pretendida: [data]',
    pedidoPrincipal:
      'Concessão judicial da aposentadoria desde a DIB pretendida, com pagamento dos valores em atraso e acréscimos legais',
    pedidoSubsidiario:
      'Anulação do indeferimento administrativo e novo exame do requerimento em prazo razoável',
    provas: PROVAS_APOS_RURAL,
    temRequerimentoAdministrativo: true,
  },
  bpc: {
    tituloLinha3: 'Concessão do Benefício de Prestação Continuada — BPC/LOAS',
    perfilMasculino: 'Requerente em situação de vulnerabilidade',
    perfilFeminino: 'Requerente em situação de vulnerabilidade',
    reu: 'Instituto Nacional do Seguro Social – INSS',
    objetoAcao: 'Concessão do BPC/LOAS',
    linhaValorIdentificacao: ({ dib }) =>
      dib ? `DIB pretendida: ${dib}` : 'DIB pretendida: [data]',
    pedidoPrincipal:
      'Concessão judicial do BPC desde a DIB pretendida, com pagamento das parcelas em atraso',
    pedidoSubsidiario:
      'Anulação do indeferimento e realização de nova avaliação biopsicossocial em prazo razoável',
    provas: PROVAS_BPC,
    temRequerimentoAdministrativo: true,
  },
  auxilio: {
    tituloLinha3: 'Concessão de Benefício por Incapacidade',
    perfilMasculino: 'Segurado do Regime Geral de Previdência Social',
    perfilFeminino: 'Segurada do Regime Geral de Previdência Social',
    reu: 'Instituto Nacional do Seguro Social – INSS',
    objetoAcao: 'Concessão de benefício por incapacidade',
    linhaValorIdentificacao: ({ especie }) =>
      especie ? `Benefício: ${especie}` : 'Benefício: [espécie]',
    pedidoPrincipal:
      'Concessão judicial do benefício por incapacidade desde a DIB pretendida, com pagamento das parcelas devidas',
    pedidoSubsidiario:
      'Anulação do indeferimento administrativo e realização de nova perícia em prazo razoável',
    provas: PROVAS_AUXILIO,
    temRequerimentoAdministrativo: true,
  },
}

export function configFolhaPorTipo(tipo: TipoFolhaRosto): ConfigFolhaPorTipo {
  return CONFIGS[tipo]
}

/** Mapeia chave do agente Marple → tipo canônico da folha. */
export function normalizarTipoFolha(agentKey: string): TipoFolhaRosto {
  const k = String(agentKey || '').toLowerCase()
  if (k.includes('seguro-defeso') || k.includes('defeso')) return 'seguro-defeso'
  if (k.includes('salario-maternidade') || k.includes('salário-maternidade')) {
    return 'salario-maternidade'
  }
  if (k.includes('bpc') || k.includes('loas')) return 'bpc'
  if (k.includes('auxilio') || k.includes('auxílio') || k.includes('doenca')) {
    return 'auxilio'
  }
  if (k.includes('rural') && k.includes('apos')) return 'aposentadoria-rural'
  if (k.includes('apos')) return 'aposentadoria'
  return 'aposentadoria'
}

export const TEXTO_TEMPLATE_PERFIL_SD =
  'Pescador(a) artesanal ribeirinho(a) rural'

export const TEXTO_TEMPLATE_TITULO_SD =
  'Concessão de Seguro-Defeso 2025/2026'

export const TEXTO_TEMPLATE_REU_SD =
  'União Federal – Ministério do Trabalho e Emprego'

export const TEXTO_TEMPLATE_OBJETO_SD =
  'Concessão de Seguro-Defeso 2025/2026 e cobrança das parcelas devidas.'

export const TEXTO_TEMPLATE_LINHA_DEFESO = 'Defeso: 15/11/25 a 15/03/26'

export const TEXTO_TEMPLATE_PEDIDO_PRINCIPAL_SD =
  'Pedido principal: Concessão judicial do seguro-defeso 2025/2026, independentemente de nova entrevista quando comprovados os requisitos legais, com condenação da União ao pagamento das parcelas devidas e acréscimos legais'

export const TEXTO_TEMPLATE_PEDIDO_SUBSIDIARIO_SD =
  'Pedido subsidiário: Anulação das decisões e reprocessamento em 30 dias, ou prazo judicial, com entrevista acessível, acompanhamento por pessoa de confiança e preservação da DER e dos efeitos financeiros.'

export const TEXTO_TEMPLATE_SINTESE_SD_COM_PERIODOS =
  'Parte autora exerce pesca artesanal com RGP desde [ANO RGP] e concessões em [PERÍODOS ANTERIORES]. Apesar das provas apresentadas, [SÍNTESE DOS INDEFERIMENTOS] por respostas consideradas incompatíveis na entrevista, sem individualização do quesito impeditivo.'

export const TRECHO_SINTESE_SD_PERIODOS =
  ' e concessões em [PERÍODOS ANTERIORES]'

export const TRECHO_SINTESE_SD_SEM_PERIODOS =
  ' e não possui concessões anteriores'

export { DEFESO_LINHA, PROVAS_SD }