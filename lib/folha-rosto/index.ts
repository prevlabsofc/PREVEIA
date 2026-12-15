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

export type { PosicaoFolhaRosto } from '@/lib/folha-rosto/posicao'
export {
  POSICAO_FOLHA_PADRAO,
  CHAVE_FORM_POSICAO_FOLHA,
  CHAVE_FORM_POSICAO_FOLHA_LEGADO,
  CHAVE_FORM_FOLHA_DOCX_B64,
  CHAVE_FORM_FOLHA_HTML,
  CHAVE_FORM_FOLHA_CONTEUDO,
  CHAVE_FORM_AJUSTES_LINGUAGEM,
  normalizarPosicaoFolha,
  labelPosicaoFolha,
  sanitizarNomeArquivo,
  nomesArquivosFolha,
} from '@/lib/folha-rosto/posicao'

export {
  combinarFolhaComPeticaoDocx,
  trocarNumpagesPorSectionpagesEmZip,
  stripCamposPaginaXml,
} from '@/lib/folha-rosto/combinar-peticao'

export { montarEntregaFolhaRosto } from '@/lib/folha-rosto/entregar'
export type { ArquivoEntrega } from '@/lib/folha-rosto/entregar'

export {
  isPecaProcessual,
  classificarDocumento,
} from '@/lib/folha-rosto/classificar'
export type { ClassificacaoDocumento } from '@/lib/folha-rosto/classificar'

export {
  lerPosicaoPreferida,
  posicaoDoTextoChat,
} from '@/lib/folha-rosto/preferencia'

export {
  mapearEntradaFolhaRosto,
  entradaFolhaSalarioMaternidade,
  extrairEntradaFolhaDoTexto,
} from '@/lib/folha-rosto/mapeamentos'

export { persistirFolhaNaGeracao } from '@/lib/folha-rosto/persistir-na-geracao'

export {
  documentoTemFolhaSalva,
  MSG_SEM_FOLHA,
  patchMigracaoFolhaLegada,
  posicaoDocumentoOuPadrao,
} from '@/lib/folha-rosto/documentos-antigos'
