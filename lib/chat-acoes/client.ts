/**
 * Metadados e helpers seguros para o navegador (Client Components).
 * Sem handlers, sem next/headers, sem service role, sem route.ts.
 */

export {
  marcarComoDados,
  detectarInstrucoesEmDocumento,
  AVISO_DOCUMENTO_INSTRUCOES,
} from '@/lib/chat-acoes/prompt-injection'

/** Formato dos cartões de UI (espelha ChatAcaoExecucao.ui). */
export type ChatAcaoUiCard =
  | 'confirmar_acao'
  | 'resultado_acao'
  | 'aviso_documento'

/** Metadados mínimos que a tela precisa para rotular ações. */
export type ChatAcaoMetaCliente = {
  nome: string
  /** Rótulo curto para cartão / histórico. */
  rotulo: string
}

/**
 * Rótulos amigáveis das ações conhecidas (espelho leve do registro server).
 * Não inclui handlers — só UI.
 */
export const CHAT_ACOES_META_CLIENTE: readonly ChatAcaoMetaCliente[] = [
  { nome: 'consultar_meu_plano', rotulo: 'Consultar plano' },
  { nome: 'mostrar_como', rotulo: 'Mostrar como' },
  { nome: 'criar_tarefa', rotulo: 'Criar tarefa' },
  { nome: 'listar_tarefas', rotulo: 'Listar tarefas' },
  { nome: 'concluir_tarefa', rotulo: 'Concluir tarefa' },
  { nome: 'criar_prazo', rotulo: 'Criar prazo' },
  { nome: 'buscar_documentos', rotulo: 'Buscar documentos' },
  { nome: 'abrir_documento', rotulo: 'Abrir documento' },
  { nome: 'cadastrar_cliente', rotulo: 'Cadastrar cliente' },
  { nome: 'buscar_cliente', rotulo: 'Buscar cliente' },
  { nome: 'ver_cliente', rotulo: 'Ver cliente' },
  { nome: 'editar_cliente', rotulo: 'Editar cliente' },
  { nome: 'gerar_peticao', rotulo: 'Gerar petição' },
  { nome: 'gerar_peticao_seguro_defeso', rotulo: 'Gerar Seguro-Defeso' },
  {
    nome: 'gerar_peticao_salario_maternidade',
    rotulo: 'Gerar Salário-Maternidade',
  },
  { nome: 'analisar_peticao', rotulo: 'Analisar petição' },
  { nome: 'corrigir_peticao', rotulo: 'Aplicar sugestões' },
  { nome: 'avaliar_peticao', rotulo: 'Avaliar petição' },
  { nome: 'clonar_peticao_em_modelo', rotulo: 'Clonar em modelo' },
  { nome: 'criar_modelo', rotulo: 'Criar modelo' },
  { nome: 'gerar_contrato', rotulo: 'Gerar contrato' },
  { nome: 'gerar_documentos_cliente', rotulo: 'Gerar kit contrato' },
  { nome: 'analise_previdenciaria', rotulo: 'Análise previdenciária' },
  { nome: 'ler_cnis', rotulo: 'Ler CNIS' },
] as const

export function rotuloAcaoChat(nome: string): string {
  const meta = CHAT_ACOES_META_CLIENTE.find((a) => a.nome === nome)
  return meta?.rotulo || nome.replace(/_/g, ' ')
}
