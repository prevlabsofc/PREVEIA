/**
 * Caixas [COMPLETAR: …] para campos não informados (petição + folha).
 * Nunca inventa dado; a frase permanece coerente com a caixa no lugar.
 */

export const PREFIXO_COMPLETAR = 'COMPLETAR' as const
export const PREFIXO_PENDENTE_LEGADO = 'PENDENTE' as const

export type CampoCompletar = {
  id: string
  label: string
  /** Posição aproximada no texto (índice do marcador). */
  index: number
}

const RE_CAIXA =
  /\[(?:COMPLETAR|PENDENTE):\s*([^\]]+)\]/gi

export function marcadorCompletar(nomeCampo: string): string {
  const nome = String(nomeCampo || '').trim() || 'campo'
  return `[COMPLETAR: ${nome}]`
}

export function ehMarcadorCompletar(texto: string): boolean {
  return /^\[(?:COMPLETAR|PENDENTE):/i.test(String(texto || '').trim())
}

/** Valor informado ou caixa para completar (nunca inventa). */
export function valorOuCompletar(
  valor: string | null | undefined,
  nomeCampo: string,
  pendencias?: string[],
): string {
  const v = String(valor || '').trim()
  if (v && !ehMarcadorCompletar(v)) return v
  pendencias?.push(nomeCampo)
  return marcadorCompletar(nomeCampo)
}

/** Lista caixas no texto (HTML ou plain). */
export function listarCamposCompletar(texto: string): CampoCompletar[] {
  const out: CampoCompletar[] = []
  const seen = new Set<string>()
  const src = String(texto || '')
  let m: RegExpExecArray | null
  const re = new RegExp(RE_CAIXA.source, 'gi')
  while ((m = re.exec(src)) !== null) {
    const label = String(m[1] || '').trim()
    if (!label) continue
    const id = slugCompletar(label)
    if (seen.has(id)) continue
    seen.add(id)
    out.push({ id, label, index: m.index })
  }
  return out
}

export function contarCamposCompletar(texto: string): number {
  return listarCamposCompletar(texto).length
}

export function slugCompletar(label: string): string {
  return String(label || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64) || 'campo'
}

/** HTML de preview: realce amarelo + borda pontilhada + âncora. */
export function highlightCompletarHtml(html: string): string {
  return String(html || '').replace(RE_CAIXA, (_full, nome: string) => {
    const label = String(nome || '').trim()
    const id = slugCompletar(label)
    return (
      `<span id="completar-${id}" data-completar="${id}" class="caixa-completar" ` +
      `style="background:#FEF9C3;border:1px dashed #CA8A04;padding:1px 4px;border-radius:3px;` +
      `font-weight:600;color:#854D0E;">[COMPLETAR: ${escapeHtmlAttr(label)}]</span>`
    )
  })
}

/** OOXML: envolve runs que contêm [COMPLETAR/PENDENTE] com highlight amarelo. */
export function highlightCompletarDocxXml(xml: string): string {
  // Destaca o texto do marcador com w:highlight w:val="yellow"
  return String(xml || '').replace(
    /(<w:r\b[^>]*>)([\s\S]*?<w:t[^>]*>)(\[(?:COMPLETAR|PENDENTE):\s*[^\]]+\])(<\/w:t>)/gi,
    (full, openR: string, mid: string, texto: string, closeT: string) => {
      if (/<w:highlight\b/i.test(mid) || /<w:highlight\b/i.test(openR)) {
        return full
      }
      const highlight = '<w:rPr><w:highlight w:val="yellow"/></w:rPr>'
      // Se já há rPr no meio, injeta highlight dentro
      if (/<w:rPr\b/i.test(mid)) {
        return `${openR}${mid.replace(
          /<w:rPr\b([^>]*)>/i,
          `<w:rPr$1><w:highlight w:val="yellow"/>`,
        )}${texto}${closeT}`
      }
      return `${openR}${highlight}${mid.replace(/^/, '')}${texto}${closeT}`.replace(
        `${openR}${highlight}`,
        `${openR}${highlight}`,
      )
    },
  )
}

/**
 * Normaliza [PENDENTE: X] → [COMPLETAR: X] para exibição unificada.
 */
export function normalizarMarcadoresCompletar(texto: string): string {
  return String(texto || '').replace(
    /\[PENDENTE:\s*([^\]]+)\]/gi,
    (_f, nome: string) => marcadorCompletar(String(nome).trim()),
  )
}

function escapeHtmlAttr(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** CSS compartilhado para preview. */
export const CSS_CAIXA_COMPLETAR = `
.caixa-completar {
  background: #FEF9C3;
  border: 1px dashed #CA8A04;
  padding: 1px 4px;
  border-radius: 3px;
  font-weight: 600;
  color: #854D0E;
}
`
