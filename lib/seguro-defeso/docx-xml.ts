/**
 * Motor OOXML híbrido (petição matriz + folha de rosto).
 * Edita SOMENTE word/document.xml — styles/numbering/settings/header/footer/theme/media
 * permanecem byte a byte iguais ao template.
 *
 * Importante: nunca reutilizar a mesma instância RegExp com flag `g` (lastIndex).
 */

const SRC_P = '<w:p\\b[\\s\\S]*?<\\/w:p>'
const SRC_T = '<w:t(\\s[^>]*)?>([^<]*)<\\/w:t>'
const SRC_R = '<w:r\\b[\\s\\S]*?<\\/w:r>'
const SRC_TBL = '<w:tbl\\b[\\s\\S]*?<\\/w:tbl>'
const SRC_TR = '<w:tr\\b[\\s\\S]*?<\\/w:tr>'
const SRC_TC = '<w:tc\\b[\\s\\S]*?<\\/w:tc>'

export function reP(): RegExp {
  return new RegExp(SRC_P, 'g')
}
export function reT(): RegExp {
  return new RegExp(SRC_T, 'g')
}
export function reR(): RegExp {
  return new RegExp(SRC_R, 'g')
}
export function reTbl(): RegExp {
  return new RegExp(SRC_TBL, 'g')
}
export function reTr(): RegExp {
  return new RegExp(SRC_TR, 'g')
}
export function reTc(): RegExp {
  return new RegExp(SRC_TC, 'g')
}

/** Compat: getter que devolve RegExp fresco a cada acesso. */
export const W_P = {
  [Symbol.replace](
    str: string,
    replacer: string | ((substring: string, ...args: unknown[]) => string),
  ): string {
    return str.replace(reP(), replacer as (s: string) => string)
  },
  [Symbol.match](str: string): RegExpMatchArray | null {
    return str.match(reP())
  },
  [Symbol.matchAll](str: string): RegExpStringIterator<RegExpExecArray> {
    return str.matchAll(reP())
  },
  get source() {
    return SRC_P
  },
  get flags() {
    return 'g'
  },
} as unknown as RegExp

export const W_T = {
  [Symbol.matchAll](str: string): RegExpStringIterator<RegExpExecArray> {
    return str.matchAll(reT())
  },
  [Symbol.replace](
    str: string,
    replacer: string | ((substring: string, ...args: unknown[]) => string),
  ): string {
    return str.replace(reT(), replacer as (s: string) => string)
  },
} as unknown as RegExp

export const W_R = {
  [Symbol.replace](
    str: string,
    replacer: string | ((substring: string, ...args: unknown[]) => string),
  ): string {
    return str.replace(reR(), replacer as (s: string) => string)
  },
  [Symbol.matchAll](str: string): RegExpStringIterator<RegExpExecArray> {
    return str.matchAll(reR())
  },
} as unknown as RegExp

export const W_TBL = {
  [Symbol.replace](
    str: string,
    replacer: string | ((substring: string, ...args: unknown[]) => string),
  ): string {
    return str.replace(reTbl(), replacer as (s: string) => string)
  },
  [Symbol.matchAll](str: string): RegExpStringIterator<RegExpExecArray> {
    return str.matchAll(reTbl())
  },
} as unknown as RegExp

export const W_TR = {
  [Symbol.replace](
    str: string,
    replacer: string | ((substring: string, ...args: unknown[]) => string),
  ): string {
    return str.replace(reTr(), replacer as (s: string) => string)
  },
  [Symbol.matchAll](str: string): RegExpStringIterator<RegExpExecArray> {
    return str.matchAll(reTr())
  },
} as unknown as RegExp

export const W_TC = {
  [Symbol.matchAll](str: string): RegExpStringIterator<RegExpExecArray> {
    return str.matchAll(reTc())
  },
} as unknown as RegExp

export const FILL_AZUL_PLACEHOLDER = 'DCE8F2'
export const FILL_AMARELO_INSTRUCAO = 'FFF2CC'

export function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function unescapeXml(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
}

export function textoDoParagrafoXml(pXml: string): string {
  const parts: string[] = []
  for (const m of pXml.matchAll(reT())) {
    parts.push(unescapeXml(m[2] || ''))
  }
  return parts.join('')
}

export function textoPlanoDeXml(xml: string): string {
  const parts: string[] = []
  for (const m of xml.matchAll(reT())) {
    parts.push(unescapeXml(m[2] || ''))
  }
  return parts.join('')
}

/** Remove shading azul (placeholder) e amarelo (instrução) do rPr. */
export function removerShadingPlaceholderDoRpr(rPrXml: string): string {
  return rPrXml
    .replace(/<w:shd\b[^>]*w:fill="DCE8F2"[^>]*\/>/gi, '')
    .replace(/<w:shd\b[^>]*w:fill="FFF2CC"[^>]*\/>/gi, '')
}

/** @deprecated Use removerShadingPlaceholderDoRpr */
export function removerShadingAzulDoRpr(rPrXml: string): string {
  return removerShadingPlaceholderDoRpr(rPrXml)
}

/**
 * Em todo parágrafo mantido que tinha amarelo: remove só FFF2CC dos runs.
 * Não remove outras cores de layout (15354A, E9EDF2, F0F3F5, FFFFFF, etc.).
 */
export function limparShadingAmareloMantidos(xml: string): string {
  return xml.replace(reP(), (pXml) => {
    if (!/w:fill="FFF2CC"/i.test(pXml)) return pXml
    return pXml.replace(/<w:rPr>[\s\S]*?<\/w:rPr>/g, (rPr) =>
      rPr.replace(/<w:shd\b[^>]*w:fill="FFF2CC"[^>]*\/>/gi, ''),
    )
  })
}

/** Remove residual DCE8F2/FFF2CC em qualquer rPr do document.xml. */
export function limparShadingsPlaceholderRestantes(xml: string): string {
  return xml
    .replace(/<w:shd\b[^>]*w:fill="DCE8F2"[^>]*\/>/gi, '')
    .replace(/<w:shd\b[^>]*w:fill="FFF2CC"[^>]*\/>/gi, '')
}

export function substituirTextoNoRunXml(
  runXml: string,
  novoTexto: string,
  opts?: { removerShadingPlaceholder?: boolean; removerShadingAzul?: boolean },
): string {
  let out = runXml
  const limpar =
    opts?.removerShadingPlaceholder !== false &&
    opts?.removerShadingAzul !== false
  if (limpar) {
    out = out.replace(/<w:rPr>[\s\S]*?<\/w:rPr>/, (rPr) =>
      removerShadingPlaceholderDoRpr(rPr),
    )
  }
  const tMatch = out.match(/<w:t(\s[^>]*)?>([^<]*)<\/w:t>/)
  if (!tMatch || tMatch.index == null) return out
  const attrs = tMatch[1] || ''
  const attrsComSpace = /\bxml:space=/.test(attrs)
    ? attrs
    : `${attrs} xml:space="preserve"`
  const replacement = `<w:t${attrsComSpace}>${escapeXml(novoTexto)}</w:t>`
  return (
    out.slice(0, tMatch.index) +
    replacement +
    out.slice(tMatch.index + tMatch[0].length)
  )
}

/**
 * Substitui placeholders [TOKEN] no parágrafo.
 * Token inteiro em um w:t → troca só esse run (mantém rPr, tira azul/amarelo).
 * Token partido entre runs → escreve o valor no 1º run do campo e esvazia os demais.
 */
export function substituirPlaceholdersNoParagrafoXml(
  pXml: string,
  mapa: Record<string, string>,
): string {
  const texto = textoDoParagrafoXml(pXml)
  if (!/\[[^\]]{1,200}\]/.test(texto)) return pXml

  const keys = Object.keys(mapa).sort((a, b) => b.length - a.length)
  let novoTexto = texto
  let precisaColapsar = false
  const ts = [...pXml.matchAll(reT())].map((m) => unescapeXml(m[2] || ''))

  for (const k of keys) {
    const token = `[${k}]`
    if (!novoTexto.includes(token)) continue
    if (!ts.some((t) => t.includes(token))) precisaColapsar = true
    novoTexto = novoTexto.split(token).join(mapa[k] ?? '')
  }
  if (novoTexto === texto) return pXml

  if (!precisaColapsar) {
    let mudouPorRun = false
    const outRuns = pXml.replace(reR(), (runXml) => {
      const tMatch = runXml.match(/<w:t(\s[^>]*)?>([^<]*)<\/w:t>/)
      if (!tMatch) return runXml
      const t = unescapeXml(tMatch[2] || '')
      let local = t
      for (const k of keys) {
        const token = `[${k}]`
        if (local.includes(token)) local = local.split(token).join(mapa[k] ?? '')
      }
      if (local === t) return runXml
      mudouPorRun = true
      return substituirTextoNoRunXml(runXml, local)
    })
    if (mudouPorRun) {
      const ainda = textoDoParagrafoXml(outRuns)
      if (!keys.some((k) => ainda.includes(`[${k}]`))) return outRuns
    }
  }

  let out = colapsarTextoParagrafoXml(pXml, novoTexto)
  out = out.replace(/<w:rPr>[\s\S]*?<\/w:rPr>/g, (rPr) =>
    removerShadingPlaceholderDoRpr(rPr),
  )
  return out
}

export function substituirTrechoNoParagrafoXml(
  pXml: string,
  trecho: string,
  novo: string,
): string {
  if (!trecho) return pXml
  const texto = textoDoParagrafoXml(pXml)
  if (!texto.includes(trecho)) return pXml

  let mudou = false
  const porRun = pXml.replace(reR(), (runXml) => {
    const tMatch = runXml.match(/<w:t(\s[^>]*)?>([^<]*)<\/w:t>/)
    if (!tMatch) return runXml
    const t = unescapeXml(tMatch[2] || '')
    if (!t.includes(trecho)) return runXml
    mudou = true
    return substituirTextoNoRunXml(runXml, t.split(trecho).join(novo), {
      removerShadingPlaceholder: false,
    })
  })
  if (mudou) return porRun

  return colapsarTextoParagrafoXml(pXml, texto.split(trecho).join(novo))
}

/** Escreve o texto no 1º w:t e esvazia os demais (preserva runs de br/drawing). */
export function colapsarTextoParagrafoXml(
  pXml: string,
  novoTexto: string,
): string {
  const runs = [...pXml.matchAll(reT())]
  if (!runs.length) {
    if (/<\/w:p>/.test(pXml)) {
      return pXml.replace(
        /<\/w:p>/,
        `<w:r><w:t xml:space="preserve">${escapeXml(novoTexto)}</w:t></w:r></w:p>`,
      )
    }
    return pXml
  }
  let out = pXml
  for (let i = runs.length - 1; i >= 0; i--) {
    const m = runs[i]!
    const attrs = m[1] || ''
    const attrsComSpace = /\bxml:space=/.test(attrs)
      ? attrs
      : `${attrs} xml:space="preserve"`
    const texto = i === 0 ? escapeXml(novoTexto) : ''
    const replacement = `<w:t${attrsComSpace}>${texto}</w:t>`
    const start = m.index ?? 0
    out = out.slice(0, start) + replacement + out.slice(start + m[0].length)
  }
  return out
}

export function substituirPlaceholdersNoXml(
  xml: string,
  mapa: Record<string, string>,
): string {
  return xml.replace(reP(), (pXml) =>
    substituirPlaceholdersNoParagrafoXml(pXml, mapa),
  )
}

export function removerParagrafosXml(
  xml: string,
  pred: (texto: string, pXml: string) => boolean,
): string {
  return xml.replace(reP(), (pXml) => {
    const texto = textoDoParagrafoXml(pXml)
    return pred(texto, pXml) ? '' : pXml
  })
}

/** Localiza parágrafo por texto-âncora (startsWith). Erro se não achar. */
export function exigirAncora(
  xml: string,
  ancora: string,
  opts?: { includes?: boolean },
): void {
  const paras = [...xml.matchAll(reP())]
  const ok = paras.some((m) => {
    const t = textoDoParagrafoXml(m[0]).trim()
    return opts?.includes ? t.includes(ancora) : t.startsWith(ancora)
  })
  if (!ok) {
    throw new Error(`Matriz alterada: âncora ${ancora} não encontrada`)
  }
}

/** Remove bloco de parágrafos do que começa com ancoraInicio até (exclusive) ancoraFim. */
export function removerBlocoEntreAncoras(
  xml: string,
  ancoraInicio: string,
  ancoraFim: string,
): string {
  let removing = false
  let achouInicio = false
  const out = xml.replace(reP(), (pXml) => {
    const texto = textoDoParagrafoXml(pXml).trim()
    if (!removing && texto.startsWith(ancoraInicio)) {
      achouInicio = true
      removing = true
      return ''
    }
    if (removing) {
      if (texto.startsWith(ancoraFim)) {
        removing = false
        return pXml
      }
      return ''
    }
    return pXml
  })
  if (!achouInicio) {
    throw new Error(`Matriz alterada: âncora ${ancoraInicio} não encontrada`)
  }
  return out
}

/**
 * Clona o <w:p> âncora N vezes, cada um com um texto (pPr/rPr do original).
 * Se textos vazio → remove o parágrafo âncora.
 */
export function substituirAncoraPorParagrafos(
  xml: string,
  predAncora: (texto: string) => boolean,
  textos: string[],
): string {
  let achou = false
  const out = xml.replace(reP(), (pXml) => {
    const texto = textoDoParagrafoXml(pXml).trim()
    if (!predAncora(texto)) return pXml
    achou = true
    if (!textos.length) return ''
    return textos
      .map((t) => {
        let p = colapsarTextoParagrafoXml(pXml, t)
        p = p.replace(/<w:rPr>[\s\S]*?<\/w:rPr>/g, (rPr) =>
          removerShadingPlaceholderDoRpr(rPr),
        )
        return p
      })
      .join('')
  })
  if (!achou) {
    throw new Error('Matriz alterada: âncora de conteúdo IA não encontrada')
  }
  return out
}

/** Lista campos restantes: "[" + letra maiúscula (preserva [PENDENTE: …]). */
export function listarColchetesMaiusculosRestantes(xml: string): string[] {
  const plain = textoPlanoDeXml(xml)
  const found = [...plain.matchAll(/\[[A-ZÁÉÍÓÚÂÊÔÃÕÇ][^\]]{0,200}\]/g)]
    .map((m) => m[0])
    .filter((s) => !/^\[PENDENTE:/i.test(s))
  return [...new Set(found)]
}

export function assertSemColchetesMaiusculos(xml: string): void {
  const rest = listarColchetesMaiusculosRestantes(xml)
  if (rest.length) {
    throw new Error(`Campos não preenchidos na matriz: ${rest.join(', ')}`)
  }
}

export function assertSemShadingPlaceholder(xml: string): void {
  if (/w:fill="DCE8F2"/i.test(xml) || /w:fill="FFF2CC"/i.test(xml)) {
    throw new Error(
      'Shading de placeholder (DCE8F2/FFF2CC) restante no document.xml',
    )
  }
}

/**
 * Remove colunas (índices 0-based) de uma tabela identificada por âncora no texto.
 * Remove w:tc correspondente em todas as linhas e w:gridCol; redistribui larguras.
 */
export function removerColunasTabelaPorAncora(
  xml: string,
  ancoraTabela: string,
  indicesColuna: number[],
): string {
  const idxs = [...new Set(indicesColuna)].sort((a, b) => b - a)
  let achou = false
  const out = xml.replace(reTbl(), (tbl) => {
    const plain = textoPlanoDeXml(tbl)
    if (!plain.includes(ancoraTabela)) return tbl
    achou = true

    let next = tbl
    const gridMatch = next.match(/<w:tblGrid>[\s\S]*?<\/w:tblGrid>/)
    if (!gridMatch) {
      throw new Error(
        `Matriz alterada: tblGrid não encontrado (${ancoraTabela})`,
      )
    }
    const gridCols = [
      ...gridMatch[0].matchAll(/<w:gridCol\b[^>]*\/>/g),
    ]
    const widths = gridCols.map((g) => {
      const w = g[0].match(/w:w="(\d+)"/)
      return w ? Number(w[1]) : 0
    })
    const totalOrig = widths.reduce((a, b) => a + b, 0)
    for (const i of idxs) {
      if (i < 0 || i >= widths.length) {
        throw new Error(
          `Matriz alterada: coluna ${i} inexistente em ${ancoraTabela}`,
        )
      }
      widths.splice(i, 1)
    }
    const n = widths.length
    if (!n) {
      throw new Error(`Matriz alterada: tabela ${ancoraTabela} sem colunas`)
    }
    const base = Math.floor(totalOrig / n)
    const resto = totalOrig - base * n
    const newWidths = Array.from({ length: n }, (_, i) => base + (i < resto ? 1 : 0))
    const newGrid =
      '<w:tblGrid>' +
      newWidths.map((w) => `<w:gridCol w:w="${w}"/>`).join('') +
      '</w:tblGrid>'
    next = next.replace(gridMatch[0], newGrid)

    next = next.replace(reTr(), (tr) => {
      const cells = [...tr.matchAll(reTc())]
      if (!cells.length) return tr
      const keep: string[] = []
      cells.forEach((c, i) => {
        if (!idxs.includes(i)) keep.push(c[0])
      })
      const adjusted = keep.map((cell, i) => {
        const w = newWidths[i] ?? base
        if (/<w:tcW\b/.test(cell)) {
          return cell.replace(
            /<w:tcW\b[^>]*\/>/,
            `<w:tcW w:w="${w}" w:type="dxa"/>`,
          )
        }
        return cell
      })
      const trPr = tr.match(/<w:trPr>[\s\S]*?<\/w:trPr>/)?.[0] || ''
      const open = tr.match(/^<w:tr\b[^>]*>/)?.[0] || '<w:tr>'
      return `${open}${trPr}${adjusted.join('')}</w:tr>`
    })

    return next
  })
  if (!achou) {
    throw new Error(`Matriz alterada: âncora ${ancoraTabela} não encontrada`)
  }
  return out
}

/**
 * Remove linhas (w:tr) de uma tabela identificada por texto interno.
 * pred recebe o texto plano da linha (index 0 = cabeçalho, nunca removido).
 */
export function removerLinhasTabelaPorAncora(
  xml: string,
  ancoraTabela: string,
  predRemover: (textoLinha: string, index: number) => boolean,
): string {
  let achou = false
  const out = xml.replace(reTbl(), (tbl) => {
    const plain = textoPlanoDeXml(tbl)
    if (!plain.includes(ancoraTabela)) return tbl
    achou = true
    let rowIdx = 0
    return tbl.replace(reTr(), (tr) => {
      const texto = textoPlanoDeXml(tr)
      const i = rowIdx++
      if (i === 0) return tr
      return predRemover(texto, i) ? '' : tr
    })
  })
  if (!achou) {
    throw new Error(`Matriz alterada: âncora ${ancoraTabela} não encontrada`)
  }
  return out
}

/** Extrai sectPr do document.xml para comparação. */
export function extrairSectPr(xml: string): string {
  return xml.match(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/)?.[0] || ''
}

/** Partes do zip que devem permanecer idênticas ao template. */
export const PARTES_IMUTAVEIS_DOCX = [
  'word/styles.xml',
  'word/numbering.xml',
  'word/settings.xml',
  'word/header1.xml',
  'word/footer1.xml',
  'word/theme/theme1.xml',
] as const
