import type { PropostaEdicaoChat } from '@/lib/editor/types'
import {
  iniciarEdicaoViaChat,
  textoDoEstado,
} from '@/lib/editor/edicao-cliente'

/**
 * Pedido de edição via chat no editor.
 * Consome 1 mensagem (servidor /api/documento-editar).
 * Edição manual no TipTap NÃO deve chamar isto.
 */

export type PedidoEdicaoChat = {
  htmlAtual: string
  instrucao: string
  documentId?: string | null
}

/**
 * Compat: retorna proposta agregada após o stream (sem UI ao vivo).
 * Preferir `iniciarEdicaoViaChat` + componentes de prévia.
 */
export async function pedirEdicaoViaChat(
  pedido: PedidoEdicaoChat,
): Promise<PropostaEdicaoChat> {
  const instrucao = pedido.instrucao.trim()
  const htmlAntes = pedido.htmlAtual || '<p></p>'
  const texto = htmlAntes
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .trimEnd()

  const final = await new Promise<ReturnType<typeof textoDoEstado>>((resolve, reject) => {
    const { promise } = iniciarEdicaoViaChat({
      instrucao,
      texto,
      documentId: pedido.documentId,
      onEstado: () => {},
    })
    void promise.then((e) => {
      if (e.erro) reject(new Error(e.erro))
      else resolve(textoDoEstado(e))
    })
  })

  const htmlDepois = final
    .split(/\n/)
    .map((l) => {
      const esc = l
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
      return `<p>${esc || '<br>'}</p>`
    })
    .join('')

  return {
    instrucao,
    htmlAntes,
    htmlDepois,
    mock: false,
  }
}
