/**
 * Detecta se a pergunta é sobre cliente específico / CPF / documento da conversa.
 * Nestes casos a FAQ NÃO deve ser usada.
 */

const CPF_RE =
  /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b|\bcpf\b/i

const DOC_NB_RE =
  /\b(?:NB|N[º°]?\s*B\.?)\s*[:.]?\s*\d{5,}\b|\bprotocolo\s*[:.]?\s*\d{5,}\b/i

const CLIENTE_EXPLICITO_RE =
  /\b(?:meu\s+cliente|minha\s+cliente|do\s+cliente|da\s+cliente|para\s+o\s+cliente|para\s+a\s+cliente|desse\s+cliente|dessa\s+cliente|neste\s+caso|neste\s+processo|desta\s+segurada|deste\s+segurado|para\s+esta\s+pessoa|dados\s+do\s+cliente)\b/i

export type ContextoClienteFaq = {
  clienteId?: string | null
  clienteNome?: string | null
  cpf?: string | null
  nb?: string | null
  documentoIds?: string[] | null
}

function nomeCitado(pergunta: string, nome: string): boolean {
  const n = nome.trim()
  if (n.length < 3) return false
  const partes = n
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/\s+/)
    .filter((p) => p.length >= 3)
  if (!partes.length) return false
  const q = pergunta
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
  // Exige pelo menos nome + sobrenome (ou 2 partes) presentes.
  let hits = 0
  for (const p of partes) {
    if (q.includes(p)) hits++
  }
  return hits >= Math.min(2, partes.length)
}

/**
 * true = NÃO usar FAQ (pergunta amarrada a pessoa/documento concreto).
 */
export function perguntaSobreClienteEspecifico(
  pergunta: string,
  ctx?: ContextoClienteFaq | null,
): boolean {
  const texto = (pergunta || '').trim()
  if (!texto) return false

  if (CPF_RE.test(texto)) return true
  if (DOC_NB_RE.test(texto)) return true
  if (CLIENTE_EXPLICITO_RE.test(texto)) return true

  if (ctx?.cpf && texto.includes(ctx.cpf.replace(/\D/g, '').slice(0, 6))) {
    // trecho do CPF da conversa
    const digits = ctx.cpf.replace(/\D/g, '')
    if (digits.length >= 6 && texto.replace(/\D/g, '').includes(digits.slice(0, 6))) {
      return true
    }
  }
  if (ctx?.nb && texto.toLowerCase().includes(String(ctx.nb).toLowerCase())) {
    return true
  }
  if (ctx?.clienteNome && nomeCitado(texto, ctx.clienteNome)) {
    return true
  }

  // Se há cliente na memória E a pergunta usa pronomes possessivos de caso.
  if (
    (ctx?.clienteId || ctx?.clienteNome) &&
    /\b(?:dela|dele|dessa|desse|nessa|nesse|o\s+caso|a\s+segurada|o\s+segurado)\b/i.test(
      texto,
    )
  ) {
    return true
  }

  return false
}
