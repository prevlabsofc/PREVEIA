/**
 * Parsers de APIs oficiais (IBGE SIDRA / BCB SGS).
 */

export type ValorExtraido = {
  chave: string
  valor: number
  vigenciaInicio: string
  trecho: string
  fonteUrl: string
}

function hoje(): string {
  return new Date().toISOString().slice(0, 10)
}

/** BCB SGS JSON: [{ data: "dd/mm/yyyy", valor: "1518.00" }] */
export function parseBcbSgs(
  corpo: string,
  opts: { chave: string; fonteUrl: string },
): ValorExtraido | null {
  try {
    const arr = JSON.parse(corpo) as Array<{ data?: string; valor?: string }>
    if (!Array.isArray(arr) || !arr.length) return null
    const row = arr[arr.length - 1]
    const valor = Number(String(row.valor || '').replace(',', '.'))
    if (!Number.isFinite(valor)) return null
    let vigenciaInicio = hoje()
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(row.data || ''))
    if (m) vigenciaInicio = `${m[3]}-${m[2]}-${m[1]}`
    return {
      chave: opts.chave,
      valor,
      vigenciaInicio,
      trecho: `BCB SGS: data=${row.data}; valor=${row.valor}`,
      fonteUrl: opts.fonteUrl,
    }
  } catch {
    return null
  }
}

/**
 * SIDRA retorna matriz JSON (1ª linha cabeçalho).
 * Procura célula numérica na última linha.
 */
export function parseIbgeSidra(
  corpo: string,
  opts: { chave: string; fonteUrl: string },
): ValorExtraido | null {
  try {
    const rows = JSON.parse(corpo) as Array<Record<string, string>>
    if (!Array.isArray(rows) || rows.length < 2) return null
    const last = rows[rows.length - 1]
    const vals = Object.values(last)
    let valor: number | null = null
    let periodo = ''
    for (const v of vals) {
      const n = Number(String(v).replace(',', '.'))
      if (Number.isFinite(n) && n !== 0) {
        // Prefer smaller magnitude for % monthly indices
        if (valor == null || Math.abs(n) < Math.abs(valor) || valor > 1000) {
          if (n > 0 && n < 1000) valor = n
          else if (valor == null) valor = n
        }
      }
      if (/^\d{6}$/.test(String(v))) periodo = String(v)
      if (/^\d{4}-\d{2}$/.test(String(v))) periodo = String(v)
    }
    if (valor == null) return null
    let vigenciaInicio = hoje()
    if (/^\d{6}$/.test(periodo)) {
      vigenciaInicio = `${periodo.slice(0, 4)}-${periodo.slice(4, 6)}-01`
    } else if (/^\d{4}-\d{2}$/.test(periodo)) {
      vigenciaInicio = `${periodo}-01`
    }
    return {
      chave: opts.chave,
      valor,
      vigenciaInicio,
      trecho: `IBGE SIDRA: período=${periodo || 'n/d'}; valor=${valor}; linha=${JSON.stringify(last).slice(0, 400)}`,
      fonteUrl: opts.fonteUrl,
    }
  } catch {
    return null
  }
}

export function extrairValorDaFonte(opts: {
  corpo: string
  url: string
  meta: Record<string, unknown>
}): ValorExtraido | null {
  const chave = String(opts.meta.chave || '')
  if (!chave) return null

  if (/api\.bcb\.gov\.br/i.test(opts.url) || opts.meta.serie_sgs != null) {
    return parseBcbSgs(opts.corpo, { chave, fonteUrl: opts.url })
  }
  if (/apisidra\.ibge\.gov\.br/i.test(opts.url) || /ibge/i.test(String(opts.meta.orgao || ''))) {
    return parseIbgeSidra(opts.corpo, { chave, fonteUrl: opts.url })
  }
  return null
}
