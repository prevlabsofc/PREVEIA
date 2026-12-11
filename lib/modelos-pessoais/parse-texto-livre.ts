/**
 * Distribui texto livre ("cliente Maria, CPF …") nos campos do modelo.
 * Heurística leve — não inventa valor se não achar.
 */

import type { VariavelModeloPessoal } from './tipos'

const PADROES: Array<{ chaves: string[]; re: RegExp }> = [
  {
    chaves: ['cliente_cpf', 'cpf_cliente', 'cpf'],
    re: /cpf\s*[:\-]?\s*(\d{3}\.?\d{3}\.?\d{3}-?\d{2})/i,
  },
  {
    chaves: ['cliente_rg', 'rg_cliente', 'rg'],
    re: /\brg\s*[:\-]?\s*([0-9.\-A-Za-z]{4,20})/i,
  },
  {
    chaves: ['nb', 'numero_beneficio'],
    re: /\b(?:nb|n[ºo°]?\s*benef[ií]cio)\s*[:\-]?\s*(\d{7,12})/i,
  },
  {
    chaves: ['der'],
    re: /\bder\s*[:\-]?\s*(\d{1,2}\/\d{1,2}\/\d{2,4})/i,
  },
  {
    chaves: ['data_nascimento', 'cliente_nascimento', 'nascimento'],
    re: /(?:nasc(?:imento)?|nascido?\s+em)\s*[:\-]?\s*(\d{1,2}\/\d{1,2}\/\d{2,4})/i,
  },
  {
    chaves: ['cliente_endereco', 'endereco_cliente', 'endereco'],
    re: /endere[cç]o\s*[:\-]?\s*(.+?)(?:\.|;|$)/i,
  },
  {
    chaves: ['oab', 'advogado_oab'],
    re: /\boab\s*[:\-]?\s*([0-9./\-A-Za-z]+)/i,
  },
  {
    chaves: ['cliente_nome', 'nome_cliente', 'nome'],
    re: /(?:cliente|autor(?:a)?|requerente)\s*[:\-]?\s*([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ\s']{2,80}?)(?:,|\s+cpf|\s+rg|\.|$)/i,
  },
]

export function distribuirTextoLivreNosCampos(
  texto: string,
  variaveis: VariavelModeloPessoal[],
): Record<string, string> {
  const out: Record<string, string> = {}
  const t = (texto || '').trim()
  if (!t) return out

  const chaveSet = new Set(
    variaveis.filter((v) => v.variavel !== false).map((v) => v.chave),
  )

  for (const p of PADROES) {
    const m = t.match(p.re)
    if (!m?.[1]) continue
    const valor = m[1].trim()
    for (const c of p.chaves) {
      if (chaveSet.has(c) && !out[c]) out[c] = valor
    }
  }

  // Nome solto no início: "Maria Silva, CPF ..."
  if (!Object.keys(out).some((k) => k.includes('nome'))) {
    const m = t.match(/^([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ\s']{2,60}?)\s*,/)
    if (m?.[1]) {
      for (const c of ['cliente_nome', 'nome_cliente', 'nome']) {
        if (chaveSet.has(c)) out[c] = m[1].trim()
      }
    }
  }

  return out
}

export { highlightPreviewHtml, PLACEHOLDER_PREENCHER, aplicarDadosNoPreview } from './preview-utils'
