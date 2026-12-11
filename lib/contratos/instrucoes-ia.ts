/** Textos vazios / placeholder que não devem acionar personalização por IA. */
const IGNORAR = [
  'opcional — informação relevante',
  'opcional – informação relevante',
  'informação relevante sobre o caso',
  'descreva detalhes do caso',
]

export function limparInstrucaoIa(texto: unknown): string {
  const t = String(texto ?? '').trim()
  if (!t) return ''
  const lower = t.toLowerCase()
  if (IGNORAR.some((p) => lower === p || lower.startsWith(p))) return ''
  return t
}

/** Campos do formulário / agente que indicam pedido de personalização com IA. */
export function temInstrucoesPersonalizacaoIa(
  fd: Record<string, unknown> | null | undefined,
): boolean {
  if (!fd || typeof fd !== 'object') return false
  if (fd.personalizar_ia === true || fd.personalizar_ia === 'true') return true
  for (const k of [
    'instrucoes_ia',
    'instrucoes',
    'contexto',
    'observacoes',
    'extras',
  ]) {
    if (limparInstrucaoIa(fd[k])) return true
  }
  return false
}

export function instrucoesIaDoForm(
  fd: Record<string, unknown> | null | undefined,
): string {
  if (!fd || typeof fd !== 'object') return ''
  const partes = [
    'instrucoes_ia',
    'instrucoes',
    'contexto',
    'observacoes',
    'extras',
  ]
    .map((k) => limparInstrucaoIa(fd[k]))
    .filter(Boolean)
  return [...new Set(partes)].join('\n\n').trim()
}