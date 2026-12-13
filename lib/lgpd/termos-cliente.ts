/** Compara versão aceita com a vigente (uso no cliente e na API). */
export function precisaReaceitarTermos(
  versaoAceita: string | null | undefined,
  versaoAtual: string,
): boolean {
  const aceita = String(versaoAceita || '').trim()
  const atual = String(versaoAtual || '').trim()
  if (!atual) return false
  return aceita !== atual
}
