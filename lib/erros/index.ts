export {
  MarpleErro,
  MENSAGENS_ERRO,
  TIMEOUT_LONGO_MS,
  TIMEOUT_PADRAO_MS,
  type OrigemErro,
  type RelatorioErro,
  type TipoErroMarple,
} from '@/lib/erros/tipos'

export { gerarCodigoErro, isCodigoErroMarple } from '@/lib/erros/codigo'

export {
  classificarErroHttp,
  classificarErroRede,
  classificarErroSupabase,
  classificarErroTela,
  classificarTipoErro,
  montarRelatorioErro,
} from '@/lib/erros/classificar'

export {
  apiFetch,
  avisarSeErroHttp,
  type ApiFetchOptions,
} from '@/lib/erros/api-fetch'

export {
  tratarErroSupabase,
  lancarSeErroSupabase,
  unwrapSupabase,
  type SupabaseErrorLike,
  type TratarSupabaseOpts,
} from '@/lib/erros/supabase-erros'

export {
  definirIdentidadeErro,
  obterIdentidadeErro,
  obterVersaoApp,
  rotaSemQuery,
  rotaTelaAtual,
} from '@/lib/erros/contexto'

export {
  emitirAvisoErro,
  emitirConexaoOnline,
  ouvirAvisosErro,
  type EventoErroMarple,
  type ModoAvisoErro,
} from '@/lib/erros/bus'

export {
  enviarErroAoSuporte,
  payloadTecnicoSeguro,
  registrarErroAutomatico,
  reportarNoSentry,
} from '@/lib/erros/registrar'

export { instalarListenersErroGlobais } from '@/lib/erros/listeners'

export { reportarErro, type ReportarErroOpts } from '@/lib/erros/reportar'
