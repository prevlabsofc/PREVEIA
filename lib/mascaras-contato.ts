/** Máscaras e validação leve de contato (WhatsApp, telefone). */

/** Máscara WhatsApp/celular BR: (99) 99999-9999 ou (99) 9999-9999. */
export function mascaraWhatsApp(valor: string): string {
  const n = valor.replace(/\D/g, '').slice(0, 11)
  if (n.length <= 2) return n.length ? `(${n}` : ''
  if (n.length <= 6) return `(${n.slice(0, 2)}) ${n.slice(2)}`
  if (n.length <= 10) {
    return `(${n.slice(0, 2)}) ${n.slice(2, 6)}-${n.slice(6)}`
  }
  return `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}`
}

export function apenasDigitos(valor: string): string {
  return String(valor || '').replace(/\D/g, '')
}
