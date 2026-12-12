export {
  DIAS_RETENCAO_POS_CANCELAMENTO,
  DIAS_BLOQUEIO_ANTES_RETENCAO,
  RETENCAO_CANCELAMENTO_AVISO_D7,
  RETENCAO_CANCELAMENTO_AVISO_D1,
  EXPORT_LINK_DIAS,
  EXPORT_LINK_SEGUNDOS,
  BUCKET_EXPORTACOES,
  EXPORT_STATUS,
  EXPORT_ESCOPO,
} from '@/lib/exportacao/constantes'
export type { ExportStatus, ExportEscopo } from '@/lib/exportacao/constantes'

export type {
  ExportacaoSolicitacao,
  ExportItensResumo,
  EscopoExportacao,
} from '@/lib/exportacao/tipos'

export { resolverEscopoExportacao } from '@/lib/exportacao/escopo'
export {
  criarSolicitacaoExportacao,
  listarSolicitacoesExportacao,
} from '@/lib/exportacao/solicitar'
export {
  processarExportacaoSolicitacao,
  urlAssinadaExportacao,
} from '@/lib/exportacao/processar'
export {
  processarRetencaoCancelamento,
  limparRetencaoCancelamento,
  excluirDadosEscritorioDefinitivo,
  assinaturaDisparaRetencao,
  assinaturaAtivaDeNovo,
} from '@/lib/exportacao/retencao-cancelamento'
export type { ResultadoRetencaoCancelamento } from '@/lib/exportacao/retencao-cancelamento'
export {
  conteudoParaDocxBuffer,
  slugArquivo,
} from '@/lib/exportacao/docx-servidor'
