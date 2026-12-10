/** Municípios por UF via API do IBGE (cache em memória por sessão). */

const cache = new Map<string, string[]>()

export async function listarCidadesPorUf(uf: string): Promise<string[]> {
  const sigla = uf.trim().toUpperCase()
  if (!sigla || sigla.length !== 2) return []
  const hit = cache.get(sigla)
  if (hit) return hit

  try {
    const res = await fetch(
      `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${sigla}/municipios?orderBy=nome`,
    )
    if (!res.ok) return []
    const data = (await res.json()) as Array<{ nome?: string }>
    const nomes = data
      .map((m) => String(m.nome || '').trim())
      .filter(Boolean)
    cache.set(sigla, nomes)
    return nomes
  } catch {
    return []
  }
}
