/**
 * Poderes especiais típicos de procuração ad judicia et extra
 * (previdenciário / INSS). Marcados por padrão os mais comuns.
 */

export type PoderEspecialProcuracao = {
  id: string
  label: string
  /** Se true, já vem marcado no formulário. */
  padrao: boolean
}

export const PODERES_ESPECIAIS_PROCURACAO: PoderEspecialProcuracao[] = [
  { id: 'receber_quitar', label: 'Receber e dar quitação', padrao: true },
  { id: 'transigir', label: 'Transigir', padrao: true },
  { id: 'desistir', label: 'Desistir', padrao: true },
  { id: 'renunciar', label: 'Renunciar', padrao: false },
  { id: 'firmar_compromisso', label: 'Firmar compromisso', padrao: true },
  { id: 'confessar', label: 'Confessar', padrao: false },
  { id: 'reconhecer_procedencia', label: 'Reconhecer a procedência do pedido', padrao: false },
  { id: 'receber_citacao', label: 'Receber citação', padrao: true },
  { id: 'substabelecer', label: 'Substabelecer com ou sem reserva de poderes', padrao: true },
  { id: 'levantar_depositos', label: 'Levantar depósitos e alvarás', padrao: true },
  { id: 'receber_valores_inss', label: 'Receber valores junto ao INSS', padrao: true },
  { id: 'representar_inss', label: 'Representar perante o INSS (agências e canais digitais)', padrao: true },
]

export function poderesPadraoIds(): string[] {
  return PODERES_ESPECIAIS_PROCURACAO.filter((p) => p.padrao).map((p) => p.id)
}

export function rotulosPoderes(ids: string[]): string[] {
  const mapa = new Map(PODERES_ESPECIAIS_PROCURACAO.map((p) => [p.id, p.label]))
  return ids.map((id) => mapa.get(id) || id).filter(Boolean)
}
