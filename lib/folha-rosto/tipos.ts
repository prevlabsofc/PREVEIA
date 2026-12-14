/**
 * Tipos genéricos da folha de rosto (todos os benefícios).
 */

export type TipoFolhaRosto =
  | 'seguro-defeso'
  | 'salario-maternidade'
  | 'aposentadoria-rural'
  | 'aposentadoria'
  | 'bpc'
  | 'auxilio'

export type ProvasFolhaRosto = Record<string, boolean>

export type EscritorioFolhaRosto = {
  nome?: string
  advogados: { nome: string; oab: string }[]
  endereco: string
  telefones: string
  email: string
  logoUrl?: string
  faltantes: string[]
}

/** Campos comuns entre petições (mesma origem que a peça). */
export type DadosFolhaComum = {
  nome: string
  nascimento: string
  cpf: string
  enderecoCompleto: string
  subsecaoJudiciariaUf: string
  /** masculino | feminino ou nascido/nascida */
  sexo?: string | null
  nascidoA?: string | null
  protocolo?: string
  der?: string
  houveRecurso?: boolean | null
  numeroRecurso?: string
  dataRecurso?: string
  dataIndeferimento?: string
  dataDecisaoRecursal?: string
  valorCausaFmt?: string
  parcelasFmt?: string
  percentualHonorariosContratuais?: number | null
  /** SD */
  anosRgp?: string
  periodosBeneficiosAnteriores?: string
  /** SM / apos / aux */
  dibPretendida?: string
  especieBeneficio?: string
  dataParto?: string
}

export type ExtrasFolhaRosto = {
  perfilEscolaridade?: string
  sinteseIndeferimentos?: string
  sintese04?: string
  poderesProcuracao?: string
  renunciaExcedente?: string
  destaqueContrato?: string
  destaqueContratoPedido?: string
  provas?: Partial<ProvasFolhaRosto>
  circunstanciaSuperveniente?: string | null
  /** false → campos administrativos = "Não se aplica" */
  temRequerimentoAdministrativo?: boolean
}

export type EntradaFolhaRostoGenerica = {
  tipo: TipoFolhaRosto
  dados: DadosFolhaComum
  escritorio: EscritorioFolhaRosto
  extras?: ExtrasFolhaRosto
}

export type MapaPlaceholdersFolha = Record<string, string>

export type ResultadoValoresFolha = {
  mapa: MapaPlaceholdersFolha
  pendencias: string[]
  provas: ProvasFolhaRosto
  /** SD: substituir trecho de períodos anteriores */
  sdSemConcessoesAnteriores?: boolean
  removerCircunstanciaSuperveniente?: boolean
}

export type ResultadoGeracaoFolha = {
  buffer: Buffer
  valores: ResultadoValoresFolha
  divergencias: string[]
  modeloDisponivel: boolean
  avisos: string[]
  pendencias: string[]
}