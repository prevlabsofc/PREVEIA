import type { PropostaEdicaoChat } from '@/lib/editor/types'

/**
 * Stub de edição via chat no editor.
 *
 * TODO-INTEGRACAO (Prompt F → lib/ia + lib/planos/cota.ts):
 * - Chamar o modelo de IA com o HTML atual + instrução do advogado.
 * - Antes da chamada: verificar/consumir 1 mensagem via cota
 *   (cada pedido no chat do editor = 1 mensagem).
 * - Edição manual no TipTap NÃO deve chamar cota.
 * - Não alterar lib/ia nem lib/planos neste PR multi-agente.
 */

export type PedidoEdicaoChat = {
  htmlAtual: string
  instrucao: string
}

/**
 * Mock determinístico: aplica a instrução como nota no final do documento
 * e destaca um trecho “alterado” para a UI de Aceitar/Desfazer.
 */
export async function pedirEdicaoViaChat(
  pedido: PedidoEdicaoChat,
): Promise<PropostaEdicaoChat> {
  // TODO-INTEGRACAO: substituir por chamada real em lib/ia + debitar cota (1 mensagem).
  await new Promise((r) => setTimeout(r, 400))

  const instrucao = pedido.instrucao.trim()
  const htmlAntes = pedido.htmlAtual || '<p></p>'

  const bloco = [
    '<p><mark data-editor-proposta="1"><strong>[Proposta mock]</strong> ',
    escapeHtml(instrucao || 'sem instrução'),
    '</mark></p>',
  ].join('')

  // Insere a proposta antes do fechamento — prévia ao vivo na UI.
  const htmlDepois = htmlAntes.replace(/\s*$/, '') + bloco

  return {
    instrucao,
    htmlAntes,
    htmlDepois,
    mock: true,
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
