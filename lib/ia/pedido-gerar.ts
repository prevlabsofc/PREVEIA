/**
 * Detecção de «Gerar» / equivalentes e ações que nunca usam cartão Confirmar.
 */

/** Geração de petição/folha: a resposta «Gerar» no chat é a confirmação. */
export const ACOES_GERACAO_SEM_CONFIRMAR_CARTAO = new Set([
  'gerar_peticao',
  'gerar_peticao_seguro_defeso',
])

export function geracaoPeticaoPulaConfirmacao(nomeAcao: string): boolean {
  return ACOES_GERACAO_SEM_CONFIRMAR_CARTAO.has(nomeAcao)
}

function norm(s: string): string {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[!?.,;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const FRASES_GERAR = new Set([
  'gerar',
  'gera',
  'gere',
  'pode gerar',
  'pode gerar agora',
  'gerar agora',
  'gera agora',
  'gere agora',
  'sim',
  'sim pode',
  'pode',
  'pode mandar',
  'manda',
  'mandar',
  'nao tenho mais nada',
  'nao tenho mais',
  'sem mais nada',
  'pode seguir',
  'segue',
  'ok',
  'ok gerar',
  'fechou',
  'confirma',
  'confirmar',
])

/**
 * True quando a mensagem do usuário é um pedido curto para gerar agora
 * (após a parada única), sem novos dados substanciais.
 */
export function mensagemPedeGerarAgora(raw: string | null | undefined): boolean {
  const t = norm(raw || '')
  if (!t) return false
  if (FRASES_GERAR.has(t)) return true
  if (/^(sim[, ]+)?(pode[, ]+)?(gerar|gera|gere)(\s+agora)?$/.test(t)) return true
  if (/^(gera|gerar|gere)(\s+a\s+peticao)?(\s+agora)?$/.test(t)) return true
  if (/^nao tenho mais nada/.test(t) && t.length < 40) return true
  return false
}
