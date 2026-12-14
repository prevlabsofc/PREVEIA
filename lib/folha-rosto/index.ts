export type {
  DadosFolhaComum,
  EntradaFolhaRostoGenerica,
  EscritorioFolhaRosto,
  ExtrasFolhaRosto,
  ProvasFolhaRosto,
  ResultadoGeracaoFolha,
  ResultadoValoresFolha,
  TipoFolhaRosto,
} from '@/lib/folha-rosto/tipos'

export {
  configFolhaPorTipo,
  normalizarTipoFolha,
} from '@/lib/folha-rosto/config-por-tipo'

export {
  TEXTO_SEM_RECURSO,
  TEXTO_NAO_SE_APLICA,
  PLACEHOLDERS_FOLHA_ROSTO,
  calcularIdadeAnos,
  generoFeminino,
  inferirProvasFolhaGenerica,
  labelsProvasPorTipo,
  montarSinteseIndeferimentoAuto,
  montarValoresFolha,
  periodosAnterioresInformativos,
  sinteseIndeferimentoAposVirgula,
} from '@/lib/folha-rosto/valores'

export {
  CAMINHO_MODELO_FOLHA_PADRAO,
  TEXTOS_FIXOS_FOLHA_ESTRUTURA,
  assertUmaPaginaHeuristica,
  carregarModeloFolhaRosto,
  compararPartesImutaveisFolha,
  conferirTextosFixosFolha,
  gerarFolhaRosto,
  modeloFolhaRostoDisponivel,
  resolverCaminhoModeloFolhaRosto,
  textoPlanoFolhaDocx,
} from '@/lib/folha-rosto/gerar-folha-rosto'