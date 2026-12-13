/** Monta endereço legível a partir das colunas já existentes em offices/lawyers. */

export type EnderecoPartes = {
  logradouro?: string | null
  numero?: string | null
  complemento?: string | null
  bairro?: string | null
  cidade?: string | null
  uf?: string | null
  cep?: string | null
  /** Fallback legado (lawyers.endereco) */
  endereco?: string | null
}

export function formatarEnderecoSobre(p: EnderecoPartes): string | null {
  const log = String(p.logradouro || '').trim()
  const num = String(p.numero || '').trim()
  const comp = String(p.complemento || '').trim()
  const bairro = String(p.bairro || '').trim()
  const cidade = String(p.cidade || '').trim()
  const uf = String(p.uf || '').trim().toUpperCase()
  const cep = String(p.cep || '').trim()
  const legado = String(p.endereco || '').trim()

  const linha1 = [log, num].filter(Boolean).join(', ')
  const comComp = [linha1, comp].filter(Boolean).join(' — ')
  const cidadeUf = [cidade, uf].filter(Boolean).join('/')
  const partes = [comComp, bairro, cidadeUf, cep ? `CEP ${cep}` : ''].filter(
    Boolean,
  )
  if (partes.length > 0) return partes.join(' · ')
  return legado || null
}
