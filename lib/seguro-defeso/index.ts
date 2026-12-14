/**
 * Barrel browser-safe do Seguro-Defeso.
 * NÃO reexportar módulos Node-only (fs/path/pizzip): folha-rosto.ts etc.
 * APIs/scripts devem importar folha-rosto / relatorio-conferencia diretamente.
 */

export {
  AGENT_SEGURO_DEFESO,
  MARKER_SEGURO_DEFESO,
  PARCELAS_DEFESO,
  PERIODO_DEFESO_FIM,
  PERIODO_DEFESO_INICIO,
  SALARIO_MINIMO_DEFESO_2026,
  TITULO_ACAO_SEGURO_DEFESO,
} from '@/lib/seguro-defeso/constantes'
export type {
  AdvogadoAssinaturaDefeso,
  BlocoSeguroDefeso,
  ConteudoSeguroDefeso,
  DadosSeguroDefeso,
  VarianteAB,
  VarianteLaboral,
} from '@/lib/seguro-defeso/tipos'
export {
  calcularValorCausaDefeso,
  formatarReaisDefeso,
} from '@/lib/seguro-defeso/valor-causa'
export {
  CAMPOS_TEXTO_ADVOGADO_SEGURO_DEFESO,
  formSeguroDefesoTemErros,
  LABELS_TEXTO_ADVOGADO_SEGURO_DEFESO,
  mensagemTextosAdvogadoPendentes,
  primeiroErroFormSeguroDefeso,
  textosAdvogadoPendentesSeguroDefeso,
  validarFormularioSeguroDefeso,
  type CampoTextoAdvogadoSeguroDefeso,
  type ErrosFormSeguroDefeso,
} from '@/lib/seguro-defeso/validar'
export {
  camposFormPendenciaSeguroDefeso,
  dadosSeguroDefesoDoForm,
  isSeguroDefesoStructured,
  LABELS_CAMPOS_SEGURO_DEFESO,
  marcadorPendente,
  montarConteudoSeguroDefeso,
  parseConteudoSeguroDefeso,
  parseHouveRecursoForm,
  sanitizarTextoPeca,
  serializarConteudoSeguroDefeso,
} from '@/lib/seguro-defeso/montar-conteudo'
export {
  CLASSIFICACAO_APTA,
  CLASSIFICACAO_PENDENTE,
  relatorioPermiteConfirmacao,
  type RelatorioConferenciaSeguroDefeso,
} from '@/lib/seguro-defeso/conferencia'
export {
  nomeArquivoFolhaRosto,
  nomeArquivoPeticaoInicial,
  tituloDocumentoSeguroDefeso,
} from '@/lib/seguro-defeso/nomes'
export {
  conteudoParaTextoEditavel,
  draftParaEditor,
  isProjecaoEditorSeguroDefeso,
  textoEditavelParaSerializado,
} from '@/lib/seguro-defeso/editor-projection'
