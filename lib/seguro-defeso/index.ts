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
} from '@/lib/seguro-defeso/tipos'
export {
  calcularValorCausaDefeso,
  formatarReaisDefeso,
} from '@/lib/seguro-defeso/valor-causa'
export {
  formSeguroDefesoTemErros,
  validarFormularioSeguroDefeso,
  type ErrosFormSeguroDefeso,
} from '@/lib/seguro-defeso/validar'
export {
  dadosSeguroDefesoDoForm,
  isSeguroDefesoStructured,
  montarConteudoSeguroDefeso,
  parseConteudoSeguroDefeso,
  sanitizarTextoPeca,
  serializarConteudoSeguroDefeso,
} from '@/lib/seguro-defeso/montar-conteudo'
