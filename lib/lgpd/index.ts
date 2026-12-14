export {
  TERMOS_VERSAO_ATUAL,
  RETENCAO_MESES_PADRAO,
  RETENCAO_AVISO_DIAS,
  RASCUNHO_LGPD_BANNER,
  mostrarAvisoMinutaLgpd,
  CATEGORIAS_DOC_SENSIVEL,
  ACOES_ACESSO_DOC,
  type CategoriaDocSensivel,
  type AcaoAcessoDoc,
} from '@/lib/lgpd/constantes'

export {
  categorizarDocumentoSensivel,
  documentoEhSensivel,
} from '@/lib/lgpd/categorias'

export { registrarAcessoDocumentoSensivel } from '@/lib/lgpd/acesso'

export {
  apagarDadosCliente,
  documentoEstaAssinado,
  type OrigemExclusao,
  type ResumoExclusao,
  type ResultadoExclusaoCliente,
} from '@/lib/lgpd/exclusao'

export {
  listarCandidatosRetencao,
  processarRetencaoAnexos,
  type CandidatoRetencao,
  type ResultadoCronRetencao,
} from '@/lib/lgpd/retencao'

export {
  registrarAceiteTermos,
  montarAceiteParaInsert,
} from '@/lib/lgpd/termos'

export { precisaReaceitarTermos } from '@/lib/lgpd/termos-cliente'
