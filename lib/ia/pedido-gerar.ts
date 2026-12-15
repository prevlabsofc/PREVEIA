/**
 * Detecção de «Gerar» / equivalentes e ações que nunca usam cartão Confirmar.
 */

/**
 * Ações que executam direto (sem cartão «Confirmar»).
 * Criações reversíveis usam Desfazer (10 min); geração de petição
 * trata «Gerar/faz/manda» no chat como confirmação.
 */
export const ACOES_GERACAO_SEM_CONFIRMAR_CARTAO = new Set([
  'gerar_peticao',
  'gerar_peticao_seguro_defeso',
  'gerar_peticao_salario_maternidade',
  'cadastrar_cliente',
  'criar_tarefa',
  'criar_prazo',
  'gerar_contrato',
  'gerar_documentos_cliente',
  'corrigir_peticao',
  'analisar_peticao',
  'analise_previdenciaria',
  'ler_cnis',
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
  'ok gera',
  'ok gerar',
  'ok gere',
  'sim gera',
  'sim gerar',
  'faz',
  'faz ai',
  'faz aí',
  'pode fazer',
  'manda',
  'mandar',
  'pode mandar',
  'sim',
  'sim pode',
  'pode',
  'nao tenho mais nada',
  'nao tenho mais',
  'sem mais nada',
  'pode seguir',
  'segue',
  'ok',
  'fechou',
  'confirma',
  'confirmar',
])

/** Verbo de geração isolado (evita “fazenda”, “faz parte”). */
const RE_VERBO_GERAR =
  /\b(ok\s+|sim\s+|pode\s+)*(gera|gerar|gere|manda|mandar)(\s+agora)?\b/
const RE_FAZ_CURTO = /^(ok\s+|sim\s+|pode\s+)?faz(\s+ai|\s+aí|\s+agora)?$/

/**
 * True quando a mensagem pede para gerar agora (confirmação curta
 * ou intenção explícita no fim / corpo curto).
 */
export function mensagemPedeGerarAgora(raw: string | null | undefined): boolean {
  const t = norm(raw || '')
  if (!t) return false
  if (FRASES_GERAR.has(t)) return true
  if (/^(sim[, ]+)?(pode[, ]+)?(gerar|gera|gere)(\s+agora)?$/.test(t)) return true
  if (/^(gera|gerar|gere)(\s+a\s+peticao)?(\s+agora)?$/.test(t)) return true
  if (RE_FAZ_CURTO.test(t)) return true
  if (/^nao tenho mais nada/.test(t) && t.length < 40) return true
  // Mensagem só com o pedido (ex.: "ok gera", "pode gerar agora")
  if (t.length <= 48 && RE_VERBO_GERAR.test(t) && !/\bnao\s+(gera|gerar|gere|manda)\b/.test(t)) {
    return true
  }
  // Dados + pedido no final (ex.: "…\nok gera")
  if (/\b(ok\s+)?(pode\s+)?(gera|gerar|gere|manda)(\s+agora)?\s*$/.test(t)) {
    return true
  }
  return false
}
