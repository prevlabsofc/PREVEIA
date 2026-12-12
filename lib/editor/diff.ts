import type { DiffParte } from '@/lib/editor/types'

/** Remove tags HTML para diff textual legível. */
export function htmlParaTextoPlano(html: string): string {
  if (typeof document !== 'undefined') {
    const el = document.createElement('div')
    el.innerHTML = html
    return (el.textContent || el.innerText || '').replace(/\u00a0/g, ' ')
  }
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
}

/**
 * Diff linha a linha (LCS simplificado).
 * Suficiente para prévia aceitar/desfazer no chat do editor.
 */
export function diffLinhas(antes: string, depois: string): DiffParte[] {
  const a = antes.split('\n')
  const b = depois.split('\n')
  const n = a.length
  const m = b.length

  const dp: number[][] = Array.from({ length: n + 1 }, () =>
    Array.from({ length: m + 1 }, () => 0),
  )
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      if (a[i] === b[j]) dp[i][j] = dp[i + 1][j + 1] + 1
      else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1])
    }
  }

  const partes: DiffParte[] = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      partes.push({ tipo: 'igual', texto: a[i] })
      i++
      j++
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      partes.push({ tipo: 'removido', texto: a[i] })
      i++
    } else {
      partes.push({ tipo: 'adicionado', texto: b[j] })
      j++
    }
  }
  while (i < n) {
    partes.push({ tipo: 'removido', texto: a[i] })
    i++
  }
  while (j < m) {
    partes.push({ tipo: 'adicionado', texto: b[j] })
    j++
  }
  return partes
}

export function diffHtmlComoTexto(htmlAntes: string, htmlDepois: string): DiffParte[] {
  return diffLinhas(htmlParaTextoPlano(htmlAntes), htmlParaTextoPlano(htmlDepois))
}
