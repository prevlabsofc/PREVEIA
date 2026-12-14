/**
 * Entrada server-only da folha de rosto.
 * APIs Next devem importar daqui (bloqueia bundle de cliente cedo).
 */

import 'server-only'

export {
  CAMINHO_MODELO_FOLHA_ROSTO,
  TEXTOS_FIXOS_FOLHA_ROSTO,
  carregarModeloFolhaRosto,
  conferirTextosFixosFolha,
  gerarFolhaRostoDocx,
  modeloFolhaRostoDisponivel,
  montarHtmlPreviewFolhaRosto,
  nomeArquivoFolhaRosto,
  nomeArquivoPeticaoInicial,
  resolverCaminhoModeloFolhaRosto,
  textoPlanoFolhaDocx,
  tituloDocumentoSeguroDefeso,
  type ResultadoGeracaoFolha,
} from '@/lib/seguro-defeso/folha-rosto-impl'
