import type { TipoErroMarple } from '@/lib/erros/tipos'

const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

/** Gera sufixo curto de 6 caracteres (sem I/O/0/1 para evitar confusão na leitura). */
export function gerarSufixoCodigo(tamanho = 6): string {
  const bytes = new Uint8Array(tamanho)
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes)
  } else {
    for (let i = 0; i < tamanho; i++) {
      bytes[i] = Math.floor(Math.random() * 256)
    }
  }
  let out = ''
  for (let i = 0; i < tamanho; i++) {
    out += ALFABETO[bytes[i]! % ALFABETO.length]
  }
  return out
}

/** Formato: MRP-<TIPO>-<6 chars> — ex.: MRP-SRV-7F3K2A */
export function gerarCodigoErro(tipo: TipoErroMarple): string {
  return `MRP-${tipo}-${gerarSufixoCodigo(6)}`
}

export function isCodigoErroMarple(valor: string): boolean {
  return /^MRP-(NET|TMO|SRV|AUT|PER|NFD|TEL)-[A-Z2-9]{6}$/i.test(valor.trim())
}
