import 'server-only'

/**
 * Junta os 4 grupos de ações do chat.
 * NÃO editar este arquivo depois — adicione ações nos arquivos de grupo.
 */

import { registrarAcoes, listarAcoes, obterAcao, ehAcaoRegistrada } from '@/lib/chat-acoes/registro'
import { ACOES_CLIENTES } from '@/lib/chat-acoes/acoes/clientes'
import { ACOES_CONTRATOS } from '@/lib/chat-acoes/acoes/contratos'
import { ACOES_PETICOES } from '@/lib/chat-acoes/acoes/peticoes'
import { ACOES_APP } from '@/lib/chat-acoes/acoes/app'

registrarAcoes([
  ...ACOES_CLIENTES,
  ...ACOES_CONTRATOS,
  ...ACOES_PETICOES,
  ...ACOES_APP,
])

export {
  listarAcoes,
  obterAcao,
  ehAcaoRegistrada,
  registrarAcoes,
} from '@/lib/chat-acoes/registro'

export {
  executarAcaoChat,
  confirmarAcaoPendenteChat,
  desfazerAcaoChat,
  execucaoParaToolResult,
} from '@/lib/chat-acoes/executar'

export {
  marcarComoDados,
  detectarInstrucoesEmDocumento,
  AVISO_DOCUMENTO_INSTRUCOES,
  BLOCO_SYSTEM_DADOS_VS_INSTRUCOES,
  ultimaMensagemPedeAcao,
} from '@/lib/chat-acoes/prompt-injection'

export { cancelarAcaoPendente } from '@/lib/chat-acoes/pending'

export type {
  ChatAcaoDefinicao,
  ChatAcaoResultado,
  ChatAcaoExecucao,
  ChatAcaoHandlerCtx,
} from '@/lib/chat-acoes/tipos'

/** Lista congelada no boot (útil para tools Anthropic). */
export const CHAT_ACOES_REGISTRADAS = listarAcoes()
