/** Tipos do modelo fixo Seguro-Defeso (form → conteúdo → HTML/DOCX). */

export type VarianteAB = 'A' | 'B'

/** A/B da matriz; OUTRA bloqueia a geração da petição. */
export type VarianteLaboral = VarianteAB | 'OUTRA'

export type AdvogadoAssinaturaDefeso = {
  nome: string
  oab: string
}

export type TimelineEventoDefeso = {
  data: string
  titulo: string
  detalhe?: string
}

export type QuadroLinhaDefeso = {
  campo: string
  valor: string
}

export type DemonstrativoLinhaDefeso = {
  parcela: string
  valorDevido: string
  valorRecebido: string
  saldoDevedor: string
}

export type FiguraDefeso = {
  titulo: string
  /** Data-URL ou URL assinada (privada). */
  src: string | null
  legenda: string
  avisoSemAnexo?: string
}

/** Dados de entrada (formulário + escritório). */
export type DadosSeguroDefeso = {
  nome: string
  nacionalidade: string
  estadoCivil: string
  profissao: string
  /** Ex.: "nascido" / "nascida" */
  nascidoA: string
  nascimento: string
  rg: string
  cpf: string
  enderecoCompleto: string
  subsecaoJudiciariaUf: string
  protocolo: string
  der: string
  /** true=sim, false=não, null=não informado (pendente). */
  houveRecurso: boolean | null
  numeroRecurso?: string
  dataRecurso?: string
  dataIndeferimento: string
  dataDecisaoRecursal?: string
  dataExtratoPortal: string
  periodosBeneficiosAnteriores: string
  /** Opcional — se vazio, omite frase do ciclo anterior. */
  numeroParcelasCicloAnterior?: string
  valorUnitarioCicloAnterior?: string
  valorTotalCicloAnterior?: string
  anosDomicilioEleitoral: string
  anosColonia: string
  anosCei: string
  anosRgp: string
  colonia: string
  dataCertificadoMpa: string
  dataCadUnico: string
  dataCei: string
  dataRgp: string
  numeroRgp: string
  /** Município/UF e comunidade (variante 3.3 A). */
  municipioComunidade: string
  /** Município/UF eleitoral (variante 3.3 B). */
  municipioUfEleitoral?: string
  nomeComunidade?: string
  dataDomicilioEleitoral: string
  variante33: VarianteAB
  justificativaQuestionario33?: string
  variante34: VarianteLaboral
  dataFimVinculo?: string
  dataRetorno?: string
  temNotificacaoOrcamentaria: boolean
  dataNotificacaoOrcamentaria?: string
  /** Se true: 6.3 compreensão, 6.4 confirmação, 6.5 contexto. Se false: renumera 6.3 confirmação, 6.4 contexto. */
  perfilCompreensao: boolean
  entrevistaIntegral: string
  tesesIndividualizadas: string
  sinteseRespostasFavoraveis: string
  /** IA4 — texto puro para [CONTEXTUALIZAR AUXÍLIO DE TERCEIROS...], se confirmado. */
  textoAuxilioTerceiros?: string
  /** Preenche [COMPLEMENTO TERRITORIAL CONFORME PROVAS] — texto do advogado. */
  complementoTerritorial?: string
  /** Se null/undefined/vazio, a peça usa o padrão V3 (30%) no pedido p). */
  percentualHonorariosContratuais?: number | null
  figura01Src?: string | null
  figura02Src?: string | null
  nomeEscritorio: string
  localEscritorio: string
  advogadosAssinatura: AdvogadoAssinaturaDefeso[]
  /** Valor já recebido no ciclo atual (subtrai do valor da causa). */
  valorJaRecebido?: number
}

/** Conteúdo montado pronto para HTML/DOCX (sem marcadores de matriz). */
export type ConteudoSeguroDefeso = {
  enderecamento: string
  qualificacao: string
  tituloAcao: string
  emFace: string
  /** Capítulos já renumerados quando X é omitido. */
  secoes: {
    id: string
    titulo: string
    blocos: BlocoSeguroDefeso[]
  }[]
  pedidosIntro: string
  pedidos: string[]
  valorCausaParagrafo: string
  fechamento: string
  localDataLinha: string
  nomeEscritorio: string
  assinaturas: AdvogadoAssinaturaDefeso[]
  timeline01: { titulo: string; eventos: TimelineEventoDefeso[] }
  timeline02: { titulo: string; eventos: TimelineEventoDefeso[] }
  quadro01: { titulo: string; rows: QuadroLinhaDefeso[] }
  quadro02: { titulo: string; rows: QuadroLinhaDefeso[]; fonte: string }
  demonstrativo: {
    titulo: string
    meta: QuadroLinhaDefeso[]
    rows: DemonstrativoLinhaDefeso[]
    notas: string[]
    fundamentacao: string[]
  }
  figuras: FiguraDefeso[]
  avisos: string[]
  valorCausaFmt: string
  valorCausaExtenso: string
  /**
   * Snapshot dos dados de entrada para o preenchimento do .docx da matriz V3
   * (placeholders, A/B, condicionais). Preservado no JSON serializado.
   */
  dadosFonte?: DadosSeguroDefeso
}

export type BlocoSeguroDefeso =
  | { tipo: 'subtitulo'; texto: string }
  | { tipo: 'paragrafo'; texto: string }
  | { tipo: 'timeline'; qual: '01' | '02' }
  | { tipo: 'quadro'; qual: '01' | '02' }
  | { tipo: 'figura'; index: 0 | 1 }
  | { tipo: 'entrevista'; texto: string }
  | { tipo: 'citacao'; texto: string }
  | { tipo: 'demonstrativo' }
