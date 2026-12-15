import type { DadosRascunhoPeca } from '@/lib/rascunhos-peca/tipos'

function sortKeys(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map(sortKeys)
  const obj = value as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const k of Object.keys(obj).sort()) {
    out[k] = sortKeys(obj[k])
  }
  return out
}

export function fingerprintRascunhoPeca(dados: DadosRascunhoPeca): string {
  return JSON.stringify(sortKeys(dados))
}

export function parseDadosRascunhoPeca(raw: unknown): DadosRascunhoPeca | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const o = raw as Record<string, unknown>
  const formData =
    o.formData && typeof o.formData === 'object' && !Array.isArray(o.formData)
      ? Object.fromEntries(
          Object.entries(o.formData as Record<string, unknown>).map(([k, v]) => [
            k,
            v == null ? '' : String(v),
          ]),
        )
      : {}
  const provas = Array.isArray(o.provas)
    ? o.provas.map((p) => String(p))
    : []
  return {
    formData,
    provas,
    contexto: String(o.contexto || ''),
    observacoesCliente: String(o.observacoesCliente || ''),
    estiloPeticao:
      o.estiloPeticao === 'classico' || o.estiloPeticao === 'moderno'
        ? o.estiloPeticao
        : 'moderno',
    corPeticao: String(o.corPeticao || '#1d4ed8'),
    selectedClientId: String(o.selectedClientId || ''),
    subsecaoManual: o.subsecaoManual === true,
  }
}