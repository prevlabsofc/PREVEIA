import { mascaraCEP } from '@/lib/formatar-endereco'

export type EnderecoViaCep = {
  cep: string
  logradouro: string
  bairro: string
  cidade: string
  uf: string
  complemento?: string
}

/** Busca endereço no ViaCEP. Retorna null se CEP inválido ou API falhar. */
export async function buscarEnderecoViaCep(
  cepRaw: string,
): Promise<EnderecoViaCep | null> {
  const n = cepRaw.replace(/\D/g, '')
  if (n.length !== 8) return null
  try {
    const res = await fetch(`https://viacep.com.br/ws/${n}/json/`)
    if (!res.ok) return null
    const data = await res.json()
    if (!data || data.erro) return null
    return {
      cep: mascaraCEP(n),
      logradouro: String(data.logradouro || '').trim(),
      bairro: String(data.bairro || '').trim(),
      cidade: String(data.localidade || '').trim(),
      uf: String(data.uf || '').trim().toUpperCase(),
      complemento: String(data.complemento || '').trim() || undefined,
    }
  } catch {
    return null
  }
}
