export * from '@/lib/portal/shared'
export {
  gerarTokenPortal,
  hashTokenPortal,
  tokenFormatoValido,
  tokensIguais,
  expiresEmDias,
  estaExpirado,
  atrasoUniforme,
  ipDaRequisicao,
  userAgentDaRequisicao,
  montarSnapshotPortal,
  confirmarIdentidade,
  cpfUltimos4,
  normalizarDataNascimento,
  type ClienteParaPortal,
} from '@/lib/portal/tokens'
export { enviarEmailPortal } from '@/lib/portal/email'
export { registrarAcessoPortal, type AcaoPortalAcesso } from '@/lib/portal/acesso'
export {
  garantirChecklistPadrao,
  garantirEtapasPadrao,
} from '@/lib/portal/seed'
export { gerarResumoUploadPortal } from '@/lib/portal/resumo-upload'
